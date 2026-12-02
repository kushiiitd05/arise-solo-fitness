-- Daily quest settlement is server-only:
--  * the all-day reward is clamped per quest from the saved hunter level, never
--    trusted from quest JSON (B);
--  * the streak is written in the same transaction as the first daily clear (F);
--  * the missed-day penalty is decided and recorded here, and is informational
--    only: it never removes XP, levels, stat points or the best streak (F).
-- Lock order everywhere: users -> daily_quests -> user_stats.

CREATE OR REPLACE FUNCTION public.settle_daily_quests(p_user_id uuid, p_daily_id uuid, p_next_quests jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  hunter public.users%ROWTYPE;
  daily public.daily_quests%ROWTYPE;
  stats public.user_stats%ROWTYPE;
  done boolean;
  reward integer := 0;
  -- 24 = the largest xpMult x class modifier x HARD multiplier questEngine can issue.
  per_quest_cap integer;
  chapters integer;
  unlock boolean := false;
  streak integer;
  xp_result jsonb;
BEGIN
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO daily FROM public.daily_quests WHERE id = p_daily_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Daily quest record not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  IF p_next_quests IS NULL OR jsonb_typeof(p_next_quests) <> 'array' THEN
    RAISE EXCEPTION 'Invalid quest list' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) > 0 AND bool_and(COALESCE((value->>'completed')::boolean, false))
    INTO done FROM jsonb_array_elements(p_next_quests);
  chapters := COALESCE(hunter.chapters_unlocked, 1);
  streak := COALESCE(stats.current_streak, 0);

  -- Legacy all_completed rows have already been rewarded by the previous route.
  IF done AND NOT COALESCE(daily.all_completed, false) AND NOT COALESCE(daily.bonus_xp_claimed, false) THEN
    per_quest_cap := 24 * GREATEST(10, hunter.level * 2);
    SELECT COALESCE(sum(LEAST(per_quest_cap, GREATEST(0, floor(
      CASE WHEN jsonb_typeof(value->'xp_reward') = 'number' THEN (value->>'xp_reward')::numeric
           WHEN jsonb_typeof(value->'xp') = 'number' THEN (value->>'xp')::numeric
           ELSE 0 END)))), 0)
      INTO reward FROM jsonb_array_elements(p_next_quests) WITH ORDINALITY WHERE ordinality <= 4;
    reward := LEAST(reward, 100000);
    xp_result := public.apply_hunter_xp(p_user_id, reward);
    unlock := chapters < 4;
    chapters := LEAST(chapters + 1, 4);
    UPDATE public.users SET chapters_unlocked = chapters WHERE id = p_user_id;
    streak := CASE WHEN EXISTS (
      SELECT 1 FROM public.daily_quests WHERE user_id = p_user_id
        AND quest_date = daily.quest_date - 1 AND COALESCE(all_completed, false)
    ) THEN GREATEST(streak, 0) + 1 ELSE 1 END;
    UPDATE public.user_stats SET current_streak = streak,
      longest_streak = GREATEST(COALESCE(longest_streak, 0), streak) WHERE user_id = p_user_id;
  ELSE
    xp_result := public.apply_hunter_xp(p_user_id, 0);
  END IF;

  UPDATE public.daily_quests SET quests = p_next_quests, all_completed = done,
    bonus_xp_claimed = COALESCE(bonus_xp_claimed, false) OR done WHERE id = daily.id;
  RETURN jsonb_build_object(
    'quests', p_next_quests, 'allCompleted', done, 'xpEarned', reward,
    'leveledUp', (xp_result->>'newLevel')::integer > hunter.level, 'newLevel', xp_result->'newLevel',
    'newRank', hunter.hunter_rank, 'newXp', xp_result->'newXp', 'statPointsAwarded', xp_result->'statPointsAwarded',
    'chapters_unlocked', chapters, 'chapter_newly_unlocked', unlock,
    'currentStreak', streak, 'penaltyRisk', NOT done
  );
END;
$$;

-- Completion confirms progress already recorded by a saved workout session.
-- Direct progress writes (p_complete = false) are retired: they let a client
-- claim reps that were never submitted as a workout.
CREATE OR REPLACE FUNCTION public.record_quest_progress(
  p_user_id uuid, p_quest_id text, p_current numeric DEFAULT NULL,
  p_complete boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  daily public.daily_quests%ROWTYPE;
  quest jsonb;
  next_quests jsonb;
BEGIN
  IF p_quest_id IS NULL OR p_quest_id = '' THEN
    RAISE EXCEPTION 'Invalid quest ID' USING ERRCODE = '22023';
  END IF;
  IF NOT COALESCE(p_complete, false) THEN
    RAISE EXCEPTION 'Quest progress is recorded from saved workout sessions' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO daily FROM public.daily_quests
    WHERE user_id = p_user_id AND quest_date = (now() AT TIME ZONE 'UTC')::date FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Daily quest record not found' USING ERRCODE = 'P0002'; END IF;
  SELECT value INTO quest FROM jsonb_array_elements(daily.quests) WHERE value->>'id' = p_quest_id;
  IF quest IS NULL THEN RAISE EXCEPTION 'Quest not found' USING ERRCODE = 'P0002'; END IF;
  IF COALESCE((quest->>'current')::numeric, 0) < (quest->>'target')::numeric THEN
    RAISE EXCEPTION 'Quest target has not been reached' USING ERRCODE = '22023';
  END IF;
  SELECT jsonb_agg(CASE WHEN value->>'id' = p_quest_id THEN
    value || jsonb_build_object('current', (value->>'target')::numeric, 'completed', true)
    ELSE value END ORDER BY ordinality)
    INTO next_quests FROM jsonb_array_elements(daily.quests) WITH ORDINALITY;
  RETURN public.settle_daily_quests(p_user_id, daily.id, next_quests)
    || jsonb_build_object('success', true, 'questId', p_quest_id, 'newCurrent', (quest->>'target')::numeric);
END;
$$;

-- Called once per app load. Flags yesterday's uncleared quest row once and
-- resets the current streak when the chain is broken. No XP or stats change.
CREATE OR REPLACE FUNCTION public.check_daily_penalty(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  today date := (now() AT TIME ZONE 'UTC')::date;
  missed public.daily_quests%ROWTYPE;
  has_missed_row boolean;
  yesterday_cleared boolean;
  today_cleared boolean;
  penalty boolean := false;
  streak integer;
BEGIN
  PERFORM 1 FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO missed FROM public.daily_quests WHERE user_id = p_user_id AND quest_date = today - 1 FOR UPDATE;
  has_missed_row := FOUND;
  yesterday_cleared := has_missed_row AND COALESCE(missed.all_completed, false);
  today_cleared := EXISTS (SELECT 1 FROM public.daily_quests
    WHERE user_id = p_user_id AND quest_date = today AND COALESCE(all_completed, false));
  IF has_missed_row AND NOT yesterday_cleared AND NOT COALESCE(missed.penalty_triggered, false) THEN
    UPDATE public.daily_quests SET penalty_triggered = true WHERE id = missed.id;
    penalty := true;
  END IF;
  IF NOT yesterday_cleared AND NOT today_cleared THEN
    UPDATE public.user_stats SET current_streak = 0 WHERE user_id = p_user_id AND COALESCE(current_streak, 0) <> 0;
  END IF;
  SELECT COALESCE(current_streak, 0) INTO streak FROM public.user_stats WHERE user_id = p_user_id;
  RETURN jsonb_build_object('penalty', penalty, 'missedDate', CASE WHEN penalty THEN today - 1 END,
    'currentStreak', COALESCE(streak, 0));
END;
$$;

REVOKE ALL ON FUNCTION public.settle_daily_quests(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_quest_progress(uuid, text, numeric, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_daily_penalty(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_daily_quests(uuid, uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_quest_progress(uuid, text, numeric, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.check_daily_penalty(uuid) TO service_role;
