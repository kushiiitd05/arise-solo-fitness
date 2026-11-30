-- The original client referenced world_bosses without a checked-in table definition.
CREATE TABLE IF NOT EXISTS public.world_bosses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  max_hp integer NOT NULL CHECK (max_hp > 0),
  current_hp integer NOT NULL CHECK (current_hp >= 0),
  participants integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.world_bosses ADD COLUMN IF NOT EXISTS xp_reward integer NOT NULL DEFAULT 200;
ALTER TABLE public.world_bosses ADD COLUMN IF NOT EXISTS template_id text;
CREATE TABLE IF NOT EXISTS public.boss_participation (
  boss_id uuid NOT NULL REFERENCES public.world_bosses(id),
  user_id uuid NOT NULL REFERENCES public.users(id),
  damage_dealt bigint NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  PRIMARY KEY (boss_id, user_id)
);
ALTER TABLE public.world_bosses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.boss_participation ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Hunters can read bosses" ON public.world_bosses;
CREATE POLICY "Hunters can read bosses" ON public.world_bosses FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Hunters can read own participation" ON public.boss_participation;
CREATE POLICY "Hunters can read own participation" ON public.boss_participation FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.damage_world_boss(p_user_id uuid, p_boss_id uuid, p_damage integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE boss public.world_bosses%ROWTYPE; actual integer; newly_joined boolean;
BEGIN
  IF p_damage IS NULL OR p_damage < 1 OR p_damage > 1000 THEN
    RAISE EXCEPTION 'Damage must be between 1 and 1000' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO boss FROM public.world_bosses WHERE id = p_boss_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Boss not found' USING ERRCODE = 'P0002'; END IF;
  IF boss.current_hp <= 0 OR boss.expires_at <= now() THEN
    RETURN jsonb_build_object('newHp', boss.current_hp, 'damageDealt', 0, 'bossDefeated', false);
  END IF;
  actual := LEAST(p_damage, boss.current_hp);
  newly_joined := NOT EXISTS (SELECT 1 FROM public.boss_participation WHERE boss_id = p_boss_id AND user_id = p_user_id);
  INSERT INTO public.boss_participation (boss_id, user_id, damage_dealt) VALUES (p_boss_id, p_user_id, actual)
    ON CONFLICT (boss_id, user_id) DO UPDATE SET damage_dealt = public.boss_participation.damage_dealt + EXCLUDED.damage_dealt;
  UPDATE public.world_bosses SET current_hp = current_hp - actual,
    participants = participants + CASE WHEN newly_joined THEN 1 ELSE 0 END WHERE id = p_boss_id;
  RETURN jsonb_build_object('newHp', boss.current_hp - actual, 'damageDealt', actual, 'bossDefeated', actual = boss.current_hp);
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_boss_reward(p_user_id uuid, p_boss_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  boss public.world_bosses%ROWTYPE;
  participation public.boss_participation%ROWTYPE;
  hunter public.users%ROWTYPE;
  stats public.user_stats%ROWTYPE;
  next_xp bigint; next_level integer; level_cost bigint; points integer := 0;
  chapters integer; reward integer;
BEGIN
  SELECT * INTO boss FROM public.world_bosses WHERE id = p_boss_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Boss not found' USING ERRCODE = 'P0002'; END IF;
  IF boss.current_hp > 0 THEN RAISE EXCEPTION 'Boss has not been defeated' USING ERRCODE = '22023'; END IF;
  SELECT * INTO participation FROM public.boss_participation WHERE boss_id = p_boss_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR participation.damage_dealt <= 0 THEN RAISE EXCEPTION 'No recorded contribution to this raid' USING ERRCODE = '22023'; END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  IF participation.claimed_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'alreadyClaimed', true, 'xpEarned', 0,
      'extraction_tokens', hunter.extraction_tokens, 'chapters_unlocked', hunter.chapters_unlocked,
      'chapter_newly_unlocked', false);
  END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  reward := GREATEST(0, LEAST(boss.xp_reward, 10000));
  next_xp := hunter.current_xp + reward; next_level := hunter.level;
  LOOP
    level_cost := floor(1000 * power(next_level::numeric, 1.35));
    EXIT WHEN next_xp < level_cost;
    next_xp := next_xp - level_cost; next_level := next_level + 1; points := points + 3;
  END LOOP;
  chapters := LEAST(COALESCE(hunter.chapters_unlocked, 1) + 1, 4);
  UPDATE public.users SET extraction_tokens = COALESCE(extraction_tokens, 0) + 1,
    chapters_unlocked = chapters, current_xp = next_xp, level = next_level WHERE id = p_user_id;
  UPDATE public.user_stats SET total_xp_earned = COALESCE(total_xp_earned, 0) + reward,
    available_stat_points = COALESCE(available_stat_points, 0) + points WHERE user_id = p_user_id;
  UPDATE public.boss_participation SET claimed_at = now() WHERE boss_id = p_boss_id AND user_id = p_user_id;
  RETURN jsonb_build_object('success', true, 'alreadyClaimed', false, 'xpEarned', reward,
    'extraction_tokens', COALESCE(hunter.extraction_tokens, 0) + 1, 'chapters_unlocked', chapters,
    'chapter_newly_unlocked', chapters > COALESCE(hunter.chapters_unlocked, 1));
END;
$$;
REVOKE ALL ON FUNCTION public.damage_world_boss(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_boss_reward(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.damage_world_boss(uuid, uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_boss_reward(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.spawn_world_boss(p_name text, p_max_hp integer, p_template_id text, p_xp_reward integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE boss public.world_bosses%ROWTYPE;
BEGIN
  -- Serialize creation so concurrent visitors share one active raid.
  PERFORM pg_advisory_xact_lock(1199940021);
  SELECT * INTO boss FROM public.world_bosses WHERE current_hp > 0 AND expires_at > now() ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN
    INSERT INTO public.world_bosses (name, max_hp, current_hp, xp_reward, template_id, expires_at)
      VALUES (p_name, p_max_hp, p_max_hp, p_xp_reward, p_template_id, now() + interval '24 hours') RETURNING * INTO boss;
  END IF;
  RETURN to_jsonb(boss);
END;
$$;
REVOKE ALL ON FUNCTION public.spawn_world_boss(text, integer, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spawn_world_boss(text, integer, text, integer) TO service_role;
