-- Server-authoritative transactions prevent lost XP updates and repeated rank rewards.
-- The workout amount/trial outcome remain self-reported; these are integrity guards,
-- not proof that exercise occurred.
CREATE TABLE IF NOT EXISTS public.workout_reward_claims (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  amount integer NOT NULL CHECK (amount > 0 AND amount <= 100000),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, request_id)
);
ALTER TABLE public.workout_reward_claims ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.apply_hunter_xp(p_user_id uuid, p_amount integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE hunter public.users%ROWTYPE; stats public.user_stats%ROWTYPE;
  next_xp bigint; next_level integer; cost bigint; points integer := 0;
BEGIN
  IF p_amount IS NULL OR p_amount < 0 OR p_amount > 100000 THEN
    RAISE EXCEPTION 'Invalid XP amount' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  next_xp := hunter.current_xp + p_amount; next_level := hunter.level;
  LOOP
    cost := floor(1000 * power(next_level::numeric, 1.35));
    EXIT WHEN next_xp < cost;
    next_xp := next_xp - cost; next_level := next_level + 1; points := points + 3;
  END LOOP;
  UPDATE public.users SET current_xp = next_xp, level = next_level WHERE id = p_user_id;
  UPDATE public.user_stats SET total_xp_earned = COALESCE(total_xp_earned, 0) + p_amount,
    available_stat_points = COALESCE(available_stat_points, 0) + points WHERE user_id = p_user_id;
  RETURN jsonb_build_object('success', true, 'amountAwarded', p_amount,
    'prevLevel', hunter.level, 'newLevel', next_level, 'newXp', next_xp,
    'newRank', hunter.hunter_rank, 'prevRank', hunter.hunter_rank,
    'leveledUp', next_level > hunter.level, 'levelsGained', next_level - hunter.level,
    'statPointsAwarded', points, 'xpToNextLevel', floor(1000 * power(next_level::numeric, 1.35)),
    'totalXpEarned', COALESCE(stats.total_xp_earned, 0) + p_amount,
    'availableStatPoints', COALESCE(stats.available_stat_points, 0) + points);
END;
$$;

CREATE OR REPLACE FUNCTION public.award_workout_xp(p_user_id uuid, p_amount integer, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE existing integer; result jsonb;
BEGIN
  IF p_request_id IS NULL OR p_amount IS NULL OR p_amount < 1 OR p_amount > 100000 THEN
    RAISE EXCEPTION 'Invalid workout reward' USING ERRCODE = '22023';
  END IF;
  -- Same user lock order as quest, boss and rank transactions.
  PERFORM 1 FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT amount INTO existing FROM public.workout_reward_claims WHERE user_id = p_user_id AND request_id = p_request_id;
  IF FOUND THEN
    IF existing <> p_amount THEN RAISE EXCEPTION 'Reward request conflicts with an earlier claim' USING ERRCODE = '22023'; END IF;
    RETURN public.apply_hunter_xp(p_user_id, 0) || jsonb_build_object('alreadyAwarded', true);
  END IF;
  INSERT INTO public.workout_reward_claims (user_id, request_id, amount) VALUES (p_user_id, p_request_id, p_amount);
  UPDATE public.user_stats SET total_workouts = COALESCE(total_workouts, 0) + 1 WHERE user_id = p_user_id;
  result := public.apply_hunter_xp(p_user_id, p_amount);
  RETURN result || jsonb_build_object('alreadyAwarded', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_hunter_rank(p_user_id uuid, p_expected_rank text, p_trial_passed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE hunter public.users%ROWTYPE; stats public.user_stats%ROWTYPE;
  rank_order text[] := ARRAY['E','D','C','B','A','S','NATIONAL'];
  level_gates integer[] := ARRAY[10,20,35,50,70,90];
  xp_gates bigint[] := ARRAY[5000,20000,60000,150000,400000,1000000];
  rewards integer[] := ARRAY[1000,2000,5000,10000,25000,50000];
  rank_index integer; result jsonb;
BEGIN
  rank_index := array_position(rank_order, p_expected_rank);
  IF rank_index IS NULL OR p_trial_passed IS NULL THEN RAISE EXCEPTION 'Invalid trial request' USING ERRCODE = '22023'; END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  IF hunter.hunter_rank::text <> p_expected_rank THEN
    IF array_position(rank_order, hunter.hunter_rank::text) > rank_index THEN
      RETURN jsonb_build_object('success', true, 'alreadyAdvanced', true, 'newRank', hunter.hunter_rank, 'xpBonus', 0, 'statPoints', 0);
    END IF;
    RAISE EXCEPTION 'Hunter rank has changed; reload your profile' USING ERRCODE = '22023';
  END IF;
  IF NOT p_trial_passed THEN
    UPDATE public.user_stats SET trial_last_failed_at = now() WHERE user_id = p_user_id;
    RETURN jsonb_build_object('success', true, 'failureRecorded', true);
  END IF;
  IF rank_index = array_length(rank_order, 1) THEN RAISE EXCEPTION 'Already at maximum rank' USING ERRCODE = '22023'; END IF;
  IF stats.trial_last_failed_at IS NOT NULL AND stats.trial_last_failed_at > now() - interval '24 hours' THEN
    RAISE EXCEPTION 'Rank trial is on cooldown' USING ERRCODE = '42501';
  END IF;
  IF hunter.level < level_gates[rank_index] OR COALESCE(stats.total_xp_earned, 0) < xp_gates[rank_index] THEN
    RAISE EXCEPTION 'Gate conditions not met' USING ERRCODE = '42501';
  END IF;
  UPDATE public.users SET hunter_rank = rank_order[rank_index + 1]::public."HunterRank",
    title = CASE WHEN rank_order[rank_index + 1] = 'S' THEN 'Shadow Monarch' ELSE rank_order[rank_index + 1] || '-Rank Hunter' END
    WHERE id = p_user_id;
  UPDATE public.user_stats SET available_stat_points = COALESCE(available_stat_points, 0) + 5 WHERE user_id = p_user_id;
  result := public.apply_hunter_xp(p_user_id, rewards[rank_index]);
  RETURN result || jsonb_build_object('alreadyAdvanced', false, 'newRank', rank_order[rank_index + 1],
    'xpBonus', rewards[rank_index], 'statPoints', 5);
END;
$$;
REVOKE ALL ON FUNCTION public.apply_hunter_xp(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.award_workout_xp(uuid, integer, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.advance_hunter_rank(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_hunter_xp(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.award_workout_xp(uuid, integer, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.advance_hunter_rank(uuid, text, boolean) TO service_role;
