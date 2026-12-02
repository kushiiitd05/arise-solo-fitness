-- An arena battle is saved, rated and rewarded in one transaction. The route
-- rolls the outcome server-side; this function enforces the rank-D gate on the
-- locked hunter row, replays a request ID to its saved result, limits battles
-- per UTC day, computes ELO from the locked rating and commits XP through
-- apply_hunter_xp. XP per opponent rank mirrors src/lib/game/battleEngine.ts.

ALTER TABLE public.arena_battles ADD COLUMN IF NOT EXISTS request_id uuid;
ALTER TABLE public.arena_battles ADD COLUMN IF NOT EXISTS rating_after integer;
CREATE UNIQUE INDEX IF NOT EXISTS arena_battles_user_request_key ON public.arena_battles (user_id, request_id);
CREATE INDEX IF NOT EXISTS arena_battles_user_created_idx ON public.arena_battles (user_id, created_at);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.arena_battles FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_arena_battle(
  p_user_id uuid, p_request_id uuid, p_exercise text, p_reps integer,
  p_opponent_name text, p_opponent_rank text, p_opponent_rating integer, p_outcome text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  daily_battle_limit constant integer := 10;
  elo_k constant integer := 32;
  day_start timestamp := (now() AT TIME ZONE 'UTC')::date;
  hunter public.users%ROWTYPE; stats public.user_stats%ROWTYPE; saved public.arena_battles%ROWTYPE;
  my_rating integer; expected numeric; actual numeric; rating_change integer; new_rating integer;
  xp integer; xp_result jsonb;
BEGIN
  IF p_request_id IS NULL OR p_exercise IS NULL OR p_exercise NOT IN ('PUSH-UPS', 'SQUATS', 'SIT-UPS', 'PLANKS')
     OR p_reps IS NULL OR p_reps < 0 OR p_reps > 1000
     OR p_opponent_rank IS NULL OR p_opponent_rank NOT IN ('D', 'C', 'B', 'A', 'S')
     OR p_opponent_rating IS NULL OR p_opponent_rating NOT BETWEEN 0 AND 5000
     OR p_outcome IS NULL OR p_outcome NOT IN ('WIN', 'LOSS', 'DRAW')
     OR p_opponent_name IS NULL OR length(p_opponent_name) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Invalid arena battle' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO saved FROM public.arena_battles WHERE user_id = p_user_id AND request_id = p_request_id;
  IF FOUND THEN
    IF saved.exercise IS DISTINCT FROM p_exercise OR saved.reps_submitted IS DISTINCT FROM p_reps THEN
      RAISE EXCEPTION 'Battle request conflicts with an earlier battle' USING ERRCODE = '22023';
    END IF;
    RETURN public.apply_hunter_xp(p_user_id, 0) || jsonb_build_object('alreadyRecorded', true,
      'outcome', saved.outcome, 'xpChange', saved.xp_change, 'ratingChange', saved.rating_change,
      'newRating', saved.rating_after, 'opponentName', saved.opponent_name, 'opponentRank', saved.opponent_rank);
  END IF;

  IF hunter.hunter_rank::text = 'E' THEN
    RAISE EXCEPTION 'Arena requires Rank D' USING ERRCODE = '42501';
  END IF;
  IF (SELECT count(*) FROM public.arena_battles WHERE user_id = p_user_id AND created_at >= day_start) >= daily_battle_limit THEN
    RAISE EXCEPTION 'Daily arena limit reached' USING ERRCODE = '54000';
  END IF;

  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  my_rating := COALESCE(stats.pvp_rating, 1000);
  expected := 1 / (1 + power(10::numeric, (p_opponent_rating - my_rating) / 400.0));
  actual := CASE p_outcome WHEN 'WIN' THEN 1 WHEN 'LOSS' THEN 0 ELSE 0.5 END;
  rating_change := round(elo_k * (actual - expected))::integer;
  new_rating := GREATEST(0, my_rating + rating_change);
  xp := CASE p_outcome WHEN 'LOSS' THEN 0
    WHEN 'WIN' THEN CASE p_opponent_rank WHEN 'D' THEN 150 WHEN 'C' THEN 250 WHEN 'B' THEN 400 WHEN 'A' THEN 600 ELSE 1000 END
    ELSE CASE p_opponent_rank WHEN 'D' THEN 38 WHEN 'C' THEN 63 WHEN 'B' THEN 100 WHEN 'A' THEN 150 ELSE 250 END END;

  UPDATE public.user_stats SET pvp_rating = new_rating,
    pvp_wins = COALESCE(pvp_wins, 0) + CASE WHEN p_outcome = 'WIN' THEN 1 ELSE 0 END,
    pvp_losses = COALESCE(pvp_losses, 0) + CASE WHEN p_outcome = 'LOSS' THEN 1 ELSE 0 END
    WHERE user_id = p_user_id;
  xp_result := public.apply_hunter_xp(p_user_id, xp);
  INSERT INTO public.arena_battles (user_id, request_id, opponent_name, opponent_rank, exercise, outcome,
    xp_change, rating_change, reps_submitted, rating_after)
  VALUES (p_user_id, p_request_id, p_opponent_name, p_opponent_rank, p_exercise, p_outcome,
    xp, rating_change, p_reps, new_rating);
  RETURN xp_result || jsonb_build_object('alreadyRecorded', false,
    'outcome', p_outcome, 'xpChange', xp, 'ratingChange', rating_change, 'newRating', new_rating,
    'opponentName', p_opponent_name, 'opponentRank', p_opponent_rank,
    'pvpWins', COALESCE(stats.pvp_wins, 0) + CASE WHEN p_outcome = 'WIN' THEN 1 ELSE 0 END,
    'pvpLosses', COALESCE(stats.pvp_losses, 0) + CASE WHEN p_outcome = 'LOSS' THEN 1 ELSE 0 END);
END;
$$;
REVOKE ALL ON FUNCTION public.record_arena_battle(uuid, uuid, text, integer, text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_arena_battle(uuid, uuid, text, integer, text, text, integer, text) TO service_role;
