-- World boss raids are fed by saved workout sessions. A committed
-- record_workout_session claim strikes the active boss in the same
-- transaction, once per (user, request ID). There is no separate damage
-- endpoint or extra exercise: the client never chooses a damage amount.
-- Lock order everywhere: users -> world_bosses -> boss_participation.

-- 1. The client-amount damage path is removed.
DROP FUNCTION IF EXISTS public.damage_world_boss(uuid, uuid, integer);

-- 2. One hit per saved workout session.
CREATE TABLE IF NOT EXISTS public.boss_session_hits (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  boss_id uuid NOT NULL REFERENCES public.world_bosses(id) ON DELETE CASCADE,
  damage integer NOT NULL CHECK (damage > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, request_id),
  FOREIGN KEY (user_id, request_id) REFERENCES public.workout_reward_claims(user_id, request_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS boss_session_hits_boss_idx ON public.boss_session_hits (boss_id);
ALTER TABLE public.boss_session_hits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Hunters can read own boss hits" ON public.boss_session_hits;
CREATE POLICY "Hunters can read own boss hits" ON public.boss_session_hits FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.boss_session_hits FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.world_bosses, public.boss_participation FROM anon, authenticated;

-- 3. Strike: damage = 5 x the session's server-computed XP, at most 2500 per
--    session and never more than the boss's remaining HP. Zero-XP (capped)
--    sessions and hunters below level 10 do not strike.
CREATE OR REPLACE FUNCTION public.strike_world_boss_from_workout()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  min_raid_level constant integer := 10;
  damage_per_xp constant integer := 5;
  max_session_damage constant integer := 2500;
  hunter_level integer; boss public.world_bosses%ROWTYPE; actual integer; newly_joined boolean;
BEGIN
  IF COALESCE(NEW.units_accepted, 0) <= 0 OR COALESCE(NEW.amount, 0) <= 0 THEN RETURN NEW; END IF;
  SELECT level INTO hunter_level FROM public.users WHERE id = NEW.user_id FOR UPDATE;
  IF NOT FOUND OR hunter_level < min_raid_level THEN RETURN NEW; END IF;
  SELECT * INTO boss FROM public.world_bosses
    WHERE current_hp > 0 AND expires_at > now() ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  actual := LEAST(boss.current_hp, max_session_damage, NEW.amount::bigint * damage_per_xp)::integer;
  INSERT INTO public.boss_session_hits (user_id, request_id, boss_id, damage)
    VALUES (NEW.user_id, NEW.request_id, boss.id, actual) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN NEW; END IF;
  newly_joined := NOT EXISTS (SELECT 1 FROM public.boss_participation WHERE boss_id = boss.id AND user_id = NEW.user_id);
  INSERT INTO public.boss_participation (boss_id, user_id, damage_dealt) VALUES (boss.id, NEW.user_id, actual)
    ON CONFLICT (boss_id, user_id) DO UPDATE SET damage_dealt = public.boss_participation.damage_dealt + EXCLUDED.damage_dealt;
  UPDATE public.world_bosses SET current_hp = current_hp - actual,
    participants = participants + CASE WHEN newly_joined THEN 1 ELSE 0 END WHERE id = boss.id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.strike_world_boss_from_workout() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.strike_world_boss_from_workout() TO service_role;
DROP TRIGGER IF EXISTS workout_claim_strikes_world_boss ON public.workout_reward_claims;
CREATE TRIGGER workout_claim_strikes_world_boss AFTER INSERT ON public.workout_reward_claims
  FOR EACH ROW EXECUTE FUNCTION public.strike_world_boss_from_workout();

-- 4. One raid per UTC day: an alive boss is shared; after it falls or
--    expires, the next one spawns the following day. Returns NULL when resting.
CREATE OR REPLACE FUNCTION public.spawn_world_boss(p_name text, p_max_hp integer, p_template_id text, p_xp_reward integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE boss public.world_bosses%ROWTYPE;
  day_start timestamptz := (((now() AT TIME ZONE 'UTC')::date)::timestamp AT TIME ZONE 'UTC');
BEGIN
  IF p_name IS NULL OR length(p_name) NOT BETWEEN 1 AND 120 OR p_max_hp IS NULL OR p_max_hp NOT BETWEEN 1 AND 1000000
     OR p_xp_reward IS NULL OR p_xp_reward NOT BETWEEN 0 AND 10000 THEN
    RAISE EXCEPTION 'Invalid boss template' USING ERRCODE = '22023';
  END IF;
  -- Serialize creation so concurrent visitors share one active raid.
  PERFORM pg_advisory_xact_lock(1199940021);
  SELECT * INTO boss FROM public.world_bosses WHERE current_hp > 0 AND expires_at > now() ORDER BY created_at DESC LIMIT 1;
  IF FOUND THEN RETURN to_jsonb(boss); END IF;
  IF EXISTS (SELECT 1 FROM public.world_bosses WHERE created_at >= day_start) THEN RETURN NULL; END IF;
  INSERT INTO public.world_bosses (name, max_hp, current_hp, xp_reward, template_id, expires_at)
    VALUES (p_name, p_max_hp, p_max_hp, p_xp_reward, p_template_id, now() + interval '24 hours') RETURNING * INTO boss;
  RETURN to_jsonb(boss);
END;
$$;
REVOKE ALL ON FUNCTION public.spawn_world_boss(text, integer, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spawn_world_boss(text, integer, text, integer) TO service_role;

-- 5. Every raider with recorded damage claims once after the kill. XP goes
--    through apply_hunter_xp so the receipt matches every other reward path.
CREATE OR REPLACE FUNCTION public.claim_boss_reward(p_user_id uuid, p_boss_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  boss public.world_bosses%ROWTYPE;
  participation public.boss_participation%ROWTYPE;
  hunter public.users%ROWTYPE;
  chapters integer; reward integer; xp_result jsonb;
BEGIN
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO boss FROM public.world_bosses WHERE id = p_boss_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Boss not found' USING ERRCODE = 'P0002'; END IF;
  IF boss.current_hp > 0 THEN RAISE EXCEPTION 'Boss has not been defeated' USING ERRCODE = '22023'; END IF;
  SELECT * INTO participation FROM public.boss_participation WHERE boss_id = p_boss_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR participation.damage_dealt <= 0 THEN RAISE EXCEPTION 'No recorded contribution to this raid' USING ERRCODE = '22023'; END IF;
  IF participation.claimed_at IS NOT NULL THEN
    RETURN public.apply_hunter_xp(p_user_id, 0) || jsonb_build_object('success', true, 'alreadyClaimed', true,
      'xpEarned', 0, 'damageDealt', participation.damage_dealt, 'extraction_tokens', COALESCE(hunter.extraction_tokens, 0),
      'chapters_unlocked', COALESCE(hunter.chapters_unlocked, 1), 'chapter_newly_unlocked', false);
  END IF;
  reward := GREATEST(0, LEAST(boss.xp_reward, 10000));
  xp_result := public.apply_hunter_xp(p_user_id, reward);
  chapters := LEAST(COALESCE(hunter.chapters_unlocked, 1) + 1, 4);
  UPDATE public.users SET extraction_tokens = COALESCE(extraction_tokens, 0) + 1, chapters_unlocked = chapters WHERE id = p_user_id;
  UPDATE public.boss_participation SET claimed_at = now() WHERE boss_id = p_boss_id AND user_id = p_user_id;
  RETURN xp_result || jsonb_build_object('success', true, 'alreadyClaimed', false, 'xpEarned', reward,
    'damageDealt', participation.damage_dealt, 'extraction_tokens', COALESCE(hunter.extraction_tokens, 0) + 1,
    'chapters_unlocked', chapters, 'chapter_newly_unlocked', chapters > COALESCE(hunter.chapters_unlocked, 1));
END;
$$;
REVOKE ALL ON FUNCTION public.claim_boss_reward(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_boss_reward(uuid, uuid) TO service_role;
