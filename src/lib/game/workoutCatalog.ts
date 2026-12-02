/**
 * Server-trusted workout allowlist. The same rows are seeded into
 * public.workout_exercises (see supabase/migrations/20261202000002_*.sql);
 * workoutCatalog.test.ts fails if the two drift apart.
 *
 * XP is a game-balancing value computed from accepted work, the saved level
 * and the saved rank. Manual and camera reps are both self-reported input.
 */

export const TRACKABLE_QUEST_TYPES = ["PUSHUP", "SQUAT", "SITUP", "BURPEE", "LUNGE", "PLANK"] as const;
export type TrackableQuestType = typeof TRACKABLE_QUEST_TYPES[number];
export type WorkoutUnit = "REPS" | "SECONDS";

export interface WorkoutExerciseSpec {
  readonly id: string;
  readonly questType: TrackableQuestType;
  readonly unit: WorkoutUnit;
  readonly xpPerUnit: number;
  readonly maxUnitsPerSession: number;
}

const spec = (id: string, questType: TrackableQuestType, unit: WorkoutUnit, xpPerUnit: number, maxUnitsPerSession: number): WorkoutExerciseSpec =>
  Object.freeze({ id, questType, unit, xpPerUnit, maxUnitsPerSession });

export const WORKOUT_EXERCISES: Readonly<Record<string, WorkoutExerciseSpec>> = Object.freeze({
  pushup: spec("pushup", "PUSHUP", "REPS", 10, 200),
  diamond_pushup: spec("diamond_pushup", "PUSHUP", "REPS", 15, 200),
  wide_pushup: spec("wide_pushup", "PUSHUP", "REPS", 12, 200),
  squat: spec("squat", "SQUAT", "REPS", 12, 200),
  jump_squat: spec("jump_squat", "SQUAT", "REPS", 18, 200),
  situp: spec("situp", "SITUP", "REPS", 15, 200),
  burpee: spec("burpee", "BURPEE", "REPS", 20, 200),
  lunge: spec("lunge", "LUNGE", "REPS", 18, 200),
  plank: spec("plank", "PLANK", "SECONDS", 3, 600),
});

/** Accepted work per UTC day across all sessions; extra work is saved as history-free, zero-XP. */
export const DAILY_UNIT_CAPS: Readonly<Record<WorkoutUnit, number>> = Object.freeze({ REPS: 1000, SECONDS: 1800 });
export const MAX_ACTIVE_SECONDS = 7200;

/** Rank multipliers in tenths so client preview and SQL use identical integer math. */
const RANK_MULTIPLIER_TENTHS: Readonly<Record<string, number>> = Object.freeze({ E: 10, D: 11, C: 12, B: 15, A: 18, S: 25, NATIONAL: 25 });

export function getWorkoutExercise(id: unknown): WorkoutExerciseSpec | null {
  return typeof id === "string" && Object.prototype.hasOwnProperty.call(WORKOUT_EXERCISES, id) ? WORKOUT_EXERCISES[id] : null;
}

/** Mirrors public.record_workout_session: floor(units × xpPerUnit × (1 + 0.05·level) × rankMultiplier). */
export function previewWorkoutXp(exercise: WorkoutExerciseSpec, units: number, level: number, rank: string): number {
  if (!Number.isSafeInteger(units) || units <= 0) return 0;
  const tenths = RANK_MULTIPLIER_TENTHS[rank] ?? 10;
  const safeLevel = Math.max(1, Math.floor(level) || 1);
  return Math.min(100_000, Math.floor((units * exercise.xpPerUnit * (100 + 5 * safeLevel) * tenths) / 1000));
}

export interface WorkoutClaim {
  readonly exerciseId: string;
  readonly units: number;
  readonly requestId: string;
  readonly activeSeconds: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isCount = (value: unknown, max: number): value is number => Number.isSafeInteger(value) && (value as number) >= 1 && (value as number) <= max;

/** Validate a workout reward request. Any client-sent XP amount is ignored. */
export function parseWorkoutClaim(body: unknown): WorkoutClaim | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const input = body as Record<string, unknown>;
  const exercise = getWorkoutExercise(input.exerciseId);
  if (!exercise || typeof input.requestId !== "string" || !UUID.test(input.requestId)) return null;
  const units = exercise.unit === "REPS" ? input.acceptedReps : input.durationSeconds;
  const wrongField = exercise.unit === "REPS" ? input.durationSeconds : input.acceptedReps;
  if (wrongField !== undefined || !isCount(units, exercise.maxUnitsPerSession)) return null;
  const activeSeconds = input.activeSeconds ?? 0;
  if (!Number.isSafeInteger(activeSeconds) || (activeSeconds as number) < 0 || (activeSeconds as number) > MAX_ACTIVE_SECONDS) return null;
  return { exerciseId: exercise.id, units, requestId: input.requestId.toLowerCase(), activeSeconds: activeSeconds as number };
}
