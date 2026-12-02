import { generateDailyQuestTargets } from "@/lib/game/xpEngine";

/**
 * Rep ceilings for one trial exercise. Game balancing, not a fitness
 * assessment: without them a high-level hunter would be asked for hundreds of
 * reps in one sitting.
 */
export const TRIAL_REP_CAPS = Object.freeze({ PUSHUP: 50, SQUAT: 60, SITUP: 50 });
export const TRIAL_REST_SECONDS = 60;

export type TrialExerciseType = keyof typeof TRIAL_REP_CAPS;

export interface TrialStep {
  readonly type: TrialExerciseType;
  readonly name: string;
  readonly icon: string;
  readonly target: number;
}

const isTrialType = (type: string): type is TrialExerciseType => Object.prototype.hasOwnProperty.call(TRIAL_REP_CAPS, type);

/** Twice the daily target, capped. Only rep exercises: the app cannot log distance. */
export function buildTrialPlan(level: number, jobClass: string): readonly TrialStep[] {
  return generateDailyQuestTargets(level, jobClass).flatMap(({ type, name, icon, target }) =>
    isTrialType(type) ? [{ type, name, icon, target: Math.max(1, Math.min(TRIAL_REP_CAPS[type], Math.round(target * 2))) }] : []);
}
