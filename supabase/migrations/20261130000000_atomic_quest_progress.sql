-- Apply after the existing schema migrations. This function is server-only.
-- Quest progress, the completion claim, XP, level-ups and chapter unlock commit together.
CREATE OR REPLACE FUNCTION public.record_quest_progress(
  p_user_id uuid, p_quest_id text, p_current numeric DEFAULT NULL,
  p_complete boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  daily public.daily_quests%ROWTYPE;
  hunter public.users%ROWTYPE;
  stats public.user_stats%ROWTYPE;
  quest jsonb;
  next_quests jsonb;
  next_current numeric;
  done boolean;
  reward integer := 0;
  next_xp bigint;
  next_level integer;
  level_cost bigint;
  points integer := 0;
  chapters integer;
  unlock boolean := false;
BEGIN
  IF p_quest_id IS NULL OR p_quest_id = '' THEN
    RAISE EXCEPTION 'Invalid quest ID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO daily FROM public.daily_quests
    WHERE user_id = p_user_id AND quest_date = (now() AT TIME ZONE 'UTC')::date
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Daily quest record not found' USING ERRCODE = 'P0002'; END IF;
  SELECT value INTO quest FROM jsonb_array_elements(daily.quests) WHERE value->>'id' = p_quest_id;
  IF quest IS NULL THEN RAISE EXCEPTION 'Quest not found' USING ERRCODE = 'P0002'; END IF;
  IF p_complete THEN
    -- Completion confirms recorded progress; it must never manufacture missing reps.
    IF (quest->>'current')::numeric < (quest->>'target')::numeric THEN
      RAISE EXCEPTION 'Quest target has not been reached' USING ERRCODE = '22023';
    END IF;
    next_current := (quest->>'target')::numeric;
  ELSE
    IF p_current IS NULL OR p_current < 0 OR p_current > 1000000 OR p_current::text IN ('NaN', 'Infinity', '-Infinity') THEN
      RAISE EXCEPTION 'Invalid quest progress' USING ERRCODE = '22023';
    END IF;
    -- Keep progress monotone and bounded. Replayed/older requests cannot reopen a reward.
    next_current := LEAST((quest->>'target')::numeric, GREATEST((quest->>'current')::numeric, p_current));
  END IF;
  SELECT jsonb_agg(CASE WHEN value->>'id' = p_quest_id THEN
    value || jsonb_build_object('current', next_current, 'completed', next_current >= (value->>'target')::numeric)
    ELSE value END ORDER BY ordinality)
    INTO next_quests FROM jsonb_array_elements(daily.quests) WITH ORDINALITY;
  SELECT count(*) > 0 AND bool_and(COALESCE((value->>'completed')::boolean, false))
    INTO done FROM jsonb_array_elements(next_quests);

  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  next_xp := hunter.current_xp;
  next_level := hunter.level;
  chapters := COALESCE(hunter.chapters_unlocked, 1);
  -- Legacy all_completed rows have already been rewarded by the previous route.
  IF done AND NOT COALESCE(daily.all_completed, false) AND NOT COALESCE(daily.bonus_xp_claimed, false) THEN
    SELECT COALESCE(sum(COALESCE((value->>'xp_reward')::integer, (value->>'xp')::integer, 0)), 0)
      INTO reward FROM jsonb_array_elements(next_quests);
    next_xp := next_xp + reward;
    LOOP
      level_cost := floor(1000 * power(next_level::numeric, 1.35));
      EXIT WHEN next_xp < level_cost;
      next_xp := next_xp - level_cost;
      next_level := next_level + 1;
      points := points + 3;
    END LOOP;
    unlock := chapters < 4;
    chapters := LEAST(chapters + 1, 4);
    UPDATE public.users SET current_xp = next_xp, level = next_level, chapters_unlocked = chapters WHERE id = p_user_id;
    UPDATE public.user_stats SET total_xp_earned = COALESCE(total_xp_earned, 0) + reward,
      available_stat_points = COALESCE(available_stat_points, 0) + points WHERE user_id = p_user_id;
  END IF;
  UPDATE public.daily_quests SET quests = next_quests, all_completed = done,
    bonus_xp_claimed = COALESCE(bonus_xp_claimed, false) OR done WHERE id = daily.id;
  RETURN jsonb_build_object(
    'success', true, 'questId', p_quest_id, 'newCurrent', next_current,
    'allCompleted', done, 'quests', next_quests, 'xpEarned', reward,
    'leveledUp', next_level > hunter.level, 'newLevel', next_level,
    'newRank', hunter.hunter_rank, 'newXp', next_xp, 'statPointsAwarded', points,
    'chapters_unlocked', chapters, 'chapter_newly_unlocked', unlock,
    'penaltyRisk', NOT done
  );
END;
$$;
REVOKE ALL ON FUNCTION public.record_quest_progress(uuid, text, numeric, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_quest_progress(uuid, text, numeric, boolean) TO service_role;
