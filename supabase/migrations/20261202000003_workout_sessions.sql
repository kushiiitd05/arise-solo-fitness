-- Workout XP is computed by the server from accepted work on an allowlisted
-- exercise, the saved level and the saved rank. The client only sends
-- {exerciseId, accepted reps or seconds, requestId}. Claims are idempotent per
-- request ID, bounded per session and per UTC day, and the same transaction
-- advances the matching daily quest. Reps remain self-reported input.

-- 1. Allowlist (mirrors src/lib/game/workoutCatalog.ts; a unit test compares them).
CREATE TABLE IF NOT EXISTS public.workout_exercises (
  id text PRIMARY KEY,
  quest_type text NOT NULL,
  unit text NOT NULL CHECK (unit IN ('REPS', 'SECONDS')),
  xp_per_unit integer NOT NULL CHECK (xp_per_unit > 0 AND xp_per_unit <= 100),
  max_units_per_session integer NOT NULL CHECK (max_units_per_session > 0 AND max_units_per_session <= 3600)
);
INSERT INTO public.workout_exercises (id, quest_type, unit, xp_per_unit, max_units_per_session) VALUES
  ('pushup', 'PUSHUP', 'REPS', 10, 200),
  ('diamond_pushup', 'PUSHUP', 'REPS', 15, 200),
  ('wide_pushup', 'PUSHUP', 'REPS', 12, 200),
  ('squat', 'SQUAT', 'REPS', 12, 200),
  ('jump_squat', 'SQUAT', 'REPS', 18, 200),
  ('situp', 'SITUP', 'REPS', 15, 200),
  ('burpee', 'BURPEE', 'REPS', 20, 200),
  ('lunge', 'LUNGE', 'REPS', 18, 200),
  ('plank', 'PLANK', 'SECONDS', 3, 600)
ON CONFLICT (id) DO UPDATE SET quest_type = EXCLUDED.quest_type, unit = EXCLUDED.unit,
  xp_per_unit = EXCLUDED.xp_per_unit, max_units_per_session = EXCLUDED.max_units_per_session;
ALTER TABLE public.workout_exercises ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read workout exercises" ON public.workout_exercises;
CREATE POLICY "Anyone can read workout exercises" ON public.workout_exercises FOR SELECT USING (true);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.workout_exercises FROM anon, authenticated;

-- 2. Claims remember what was accepted and the exact outcome for retries.
ALTER TABLE public.workout_reward_claims DROP CONSTRAINT IF EXISTS workout_reward_claims_amount_check;
ALTER TABLE public.workout_reward_claims ADD CONSTRAINT workout_reward_claims_amount_check CHECK (amount >= 0 AND amount <= 100000);
ALTER TABLE public.workout_reward_claims ADD COLUMN IF NOT EXISTS exercise_id text REFERENCES public.workout_exercises(id);
ALTER TABLE public.workout_reward_claims ADD COLUMN IF NOT EXISTS unit text;
ALTER TABLE public.workout_reward_claims ADD COLUMN IF NOT EXISTS units_requested integer;
ALTER TABLE public.workout_reward_claims ADD COLUMN IF NOT EXISTS units_accepted integer NOT NULL DEFAULT 0;
ALTER TABLE public.workout_reward_claims ADD COLUMN IF NOT EXISTS result jsonb;
CREATE INDEX IF NOT EXISTS workout_reward_claims_user_day_idx ON public.workout_reward_claims (user_id, created_at);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.workout_reward_claims FROM anon, authenticated;

-- 3. The client-decided amount path is removed outright.
DROP FUNCTION IF EXISTS public.award_workout_xp(uuid, integer, uuid);

CREATE OR REPLACE FUNCTION public.record_workout_session(
  p_user_id uuid, p_request_id uuid, p_exercise_id text, p_units integer, p_active_seconds integer DEFAULT 0
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  reps_cap integer := 1000;
  seconds_cap integer := 1800;
  max_sessions integer := 40;
  day_start timestamptz := (((now() AT TIME ZONE 'UTC')::date)::timestamp AT TIME ZONE 'UTC');
  active_seconds integer := COALESCE(p_active_seconds, 0);
  exercise public.workout_exercises%ROWTYPE;
  hunter public.users%ROWTYPE;
  claim public.workout_reward_claims%ROWTYPE;
  daily public.daily_quests%ROWTYPE;
  used integer; sessions integer; accepted integer; xp integer; tenths integer;
  next_quests jsonb; settled jsonb; saved public.users%ROWTYPE; streak integer; result jsonb;
BEGIN
  IF p_request_id IS NULL OR p_exercise_id IS NULL OR p_units IS NULL OR p_units < 1 THEN
    RAISE EXCEPTION 'Invalid workout session' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO exercise FROM public.workout_exercises WHERE id = p_exercise_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown exercise' USING ERRCODE = '22023'; END IF;
  IF p_units > exercise.max_units_per_session OR active_seconds < 0 OR active_seconds > 7200 THEN
    RAISE EXCEPTION 'Workout session is outside the allowed range' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO claim FROM public.workout_reward_claims WHERE user_id = p_user_id AND request_id = p_request_id;
  IF FOUND THEN
    IF claim.exercise_id IS DISTINCT FROM p_exercise_id OR claim.units_requested IS DISTINCT FROM p_units OR claim.result IS NULL THEN
      RAISE EXCEPTION 'Reward request conflicts with an earlier claim' USING ERRCODE = '22023';
    END IF;
    RETURN claim.result || jsonb_build_object('alreadyAwarded', true);
  END IF;

  SELECT COALESCE(sum(units_accepted) FILTER (WHERE unit = exercise.unit), 0), count(*)
    INTO used, sessions FROM public.workout_reward_claims
    WHERE user_id = p_user_id AND created_at >= day_start;
  accepted := CASE WHEN sessions >= max_sessions THEN 0 ELSE GREATEST(0, LEAST(p_units,
    CASE exercise.unit WHEN 'REPS' THEN reps_cap ELSE seconds_cap END - used)) END;
  tenths := CASE hunter.hunter_rank::text WHEN 'D' THEN 11 WHEN 'C' THEN 12 WHEN 'B' THEN 15
    WHEN 'A' THEN 18 WHEN 'S' THEN 25 WHEN 'NATIONAL' THEN 25 ELSE 10 END;
  xp := LEAST(100000, (accepted::bigint * exercise.xp_per_unit * (100 + 5 * GREATEST(hunter.level, 1)) * tenths) / 1000)::integer;

  IF accepted > 0 THEN
    UPDATE public.user_stats SET total_workouts = COALESCE(total_workouts, 0) + 1 WHERE user_id = p_user_id;
    INSERT INTO public.workout_logs (user_id, started_at, completed_at, duration_seconds, total_xp_earned, exercises_completed, ar_verified)
    VALUES (p_user_id, now() - make_interval(secs => active_seconds), now(), active_seconds, xp,
      jsonb_build_array(jsonb_build_object('exerciseId', exercise.id, 'questType', exercise.quest_type,
        'unit', exercise.unit, 'units', accepted, 'verification', 'SELF_REPORTED')), false);
  END IF;
  PERFORM public.apply_hunter_xp(p_user_id, xp);

  SELECT * INTO daily FROM public.daily_quests
    WHERE user_id = p_user_id AND quest_date = (now() AT TIME ZONE 'UTC')::date FOR UPDATE;
  IF FOUND THEN
    SELECT COALESCE(jsonb_agg(CASE
      WHEN accepted > 0 AND value->>'type' = exercise.quest_type AND NOT COALESCE((value->>'completed')::boolean, false) THEN
        value || jsonb_build_object(
          'current', LEAST((value->>'target')::numeric, COALESCE((value->>'current')::numeric, 0) + accepted),
          'completed', COALESCE((value->>'current')::numeric, 0) + accepted >= (value->>'target')::numeric)
      ELSE value END ORDER BY ordinality), '[]'::jsonb)
      INTO next_quests FROM jsonb_array_elements(daily.quests) WITH ORDINALITY;
    settled := public.settle_daily_quests(p_user_id, daily.id, next_quests);
  END IF;

  SELECT * INTO saved FROM public.users WHERE id = p_user_id;
  SELECT COALESCE(current_streak, 0) INTO streak FROM public.user_stats WHERE user_id = p_user_id;
  result := jsonb_build_object(
    'success', true, 'exerciseId', exercise.id, 'unit', exercise.unit,
    'unitsRequested', p_units, 'unitsAccepted', accepted, 'capped', accepted < p_units,
    'xpAwarded', xp, 'questXp', COALESCE((settled->>'xpEarned')::integer, 0),
    'quests', COALESCE(settled->'quests', '[]'::jsonb),
    'allCompleted', COALESCE((settled->>'allCompleted')::boolean, false),
    'chapters_unlocked', COALESCE(saved.chapters_unlocked, 1),
    'chapter_newly_unlocked', COALESCE((settled->>'chapter_newly_unlocked')::boolean, false),
    'currentStreak', streak, 'prevLevel', hunter.level, 'newLevel', saved.level,
    'newXp', saved.current_xp, 'newRank', saved.hunter_rank, 'prevRank', hunter.hunter_rank,
    'leveledUp', saved.level > hunter.level, 'levelsGained', saved.level - hunter.level,
    'statPointsAwarded', 3 * (saved.level - hunter.level));
  INSERT INTO public.workout_reward_claims (user_id, request_id, amount, exercise_id, unit, units_requested, units_accepted, result)
  VALUES (p_user_id, p_request_id, xp, exercise.id, exercise.unit, p_units, accepted, result);
  RETURN result || jsonb_build_object('alreadyAwarded', false);
END;
$$;
REVOKE ALL ON FUNCTION public.record_workout_session(uuid, uuid, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_workout_session(uuid, uuid, text, integer, integer) TO service_role;

-- 4. Distance running is no longer generated (the app cannot measure it).
--    Drop it from today's and future uncleared rows so those days stay clearable.
UPDATE public.daily_quests d SET quests = (
  SELECT COALESCE(jsonb_agg(value ORDER BY ordinality), '[]'::jsonb)
  FROM jsonb_array_elements(d.quests) WITH ORDINALITY WHERE value->>'type' IS DISTINCT FROM 'CARDIO'
)
WHERE d.quest_date >= (now() AT TIME ZONE 'UTC')::date
  AND NOT COALESCE(d.all_completed, false)
  AND d.quests @> '[{"type": "CARDIO"}]'::jsonb;
