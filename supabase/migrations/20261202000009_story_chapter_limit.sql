-- Reward N unlocks story chapter N, for N from 1 to 200. This raises the old
-- limit of four in the two reward transactions. Earning rules are unchanged:
-- the first clear of a full daily plan, or one claim per defeated raid.
-- Only function bodies change; no saved row is modified, so rerunning is safe.

CREATE OR REPLACE FUNCTION public.settle_daily_quests(p_user_id uuid, p_daily_id uuid, p_next_quests jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  chapter_limit constant integer := 200;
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
    unlock := chapters < chapter_limit;
    chapters := LEAST(chapters + 1, chapter_limit);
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

CREATE OR REPLACE FUNCTION public.claim_boss_reward(p_user_id uuid, p_boss_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  chapter_limit constant integer := 200;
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
  chapters := LEAST(COALESCE(hunter.chapters_unlocked, 1) + 1, chapter_limit);
  UPDATE public.users SET extraction_tokens = COALESCE(extraction_tokens, 0) + 1, chapters_unlocked = chapters WHERE id = p_user_id;
  UPDATE public.boss_participation SET claimed_at = now() WHERE boss_id = p_boss_id AND user_id = p_user_id;
  RETURN xp_result || jsonb_build_object('success', true, 'alreadyClaimed', false, 'xpEarned', reward,
    'damageDealt', participation.damage_dealt, 'extraction_tokens', COALESCE(hunter.extraction_tokens, 0) + 1,
    'chapters_unlocked', chapters, 'chapter_newly_unlocked', chapters > COALESCE(hunter.chapters_unlocked, 1));
END;
$$;

REVOKE ALL ON FUNCTION public.settle_daily_quests(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_boss_reward(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_daily_quests(uuid, uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_boss_reward(uuid, uuid) TO service_role;
