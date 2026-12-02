/**
 * Automatic combat derived from logged exercise. There is no combat input: the
 * only argument that moves a fight is accepted work against the prescribed
 * target. Time, rest and animation never enter the calculation.
 *
 * Presentation only. HP here is a picture of plan completion; XP, quests and
 * unlocks still come from the saved workout.
 */
import { getWorkoutExercise, type WorkoutUnit } from "./workoutCatalog";

export type EncounterStageName = "engaged" | "staggered" | "finisher" | "defeated";
export type EncounterMilestone = Exclude<EncounterStageName, "engaged">;

export interface Enemy {
  readonly id: string;
  readonly name: string;
  /** Existing artwork standing in for these original opponents. */
  readonly art: string;
  /** Static CSS filter that tells apart enemies sharing a piece of artwork. */
  readonly tint: string;
}

export interface EncounterInput {
  readonly exerciseId: string;
  readonly unit: WorkoutUnit;
  /** Accepted reps or held seconds. */
  readonly units: number;
  /** The prescribed target for this set, in the same unit. */
  readonly target: number;
}

export interface Encounter {
  readonly enemy: Enemy;
  readonly units: number;
  readonly target: number;
  readonly maxHp: number;
  readonly hp: number;
  readonly damage: number;
  readonly stage: EncounterStageName;
  /** Strikes landed so far: one per rep, or one per few held seconds. */
  readonly hits: number;
  readonly milestones: readonly EncounterMilestone[];
}

export const HP_PER_UNIT: Readonly<Record<WorkoutUnit, number>> = Object.freeze({ REPS: 100, SECONDS: 20 });
/** HP falls every held second; the strike animation and sound land less often. */
export const SECONDS_PER_HIT = 5;
const STAGGER_AT = 0.5;
const FINISHER_AT = 0.8;

const enemy = (id: string, name: string, art: string, tint = "none"): Enemy => Object.freeze({ id, name, art, tint });

const GATE_WARDEN = enemy("gate-warden", "Gate Warden", "/art/igris.webp");
const HIVE_STALKER = enemy("hive-stalker", "Hive Stalker", "/art/beru.webp");
const ASHEN_SENTINEL = enemy("ashen-sentinel", "Ashen Sentinel", "/art/igris.webp", "hue-rotate(110deg) saturate(0.7)");
const FROST_RAVAGER = enemy("frost-ravager", "Frost Ravager", "/art/beru.webp", "hue-rotate(-75deg) brightness(1.15)");

export const ENEMY_ROSTER: readonly Enemy[] = Object.freeze([GATE_WARDEN, HIVE_STALKER, ASHEN_SENTINEL, FROST_RAVAGER]);

const ENEMY_BY_QUEST_TYPE: Readonly<Record<string, Enemy>> = Object.freeze({
  PUSHUP: GATE_WARDEN, SQUAT: HIVE_STALKER, SITUP: ASHEN_SENTINEL,
  LUNGE: ASHEN_SENTINEL, BURPEE: FROST_RAVAGER, PLANK: FROST_RAVAGER,
});

/** The same exercise always meets the same enemy. */
export function enemyForExercise(exerciseId: string): Enemy {
  const known = getWorkoutExercise(exerciseId);
  if (known) return ENEMY_BY_QUEST_TYPE[known.questType];
  let hash = 0;
  for (const char of exerciseId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return ENEMY_ROSTER[hash % ENEMY_ROSTER.length];
}

function stageFor(units: number, target: number): EncounterStageName {
  if (units >= target) return "defeated";
  if (units <= 0) return "engaged";
  if (units / target >= FINISHER_AT || target - units === 1) return "finisher";
  return units / target >= STAGGER_AT ? "staggered" : "engaged";
}

const MILESTONES: Readonly<Record<EncounterStageName, readonly EncounterMilestone[]>> = Object.freeze({
  engaged: Object.freeze([]),
  staggered: Object.freeze(["staggered"] as const),
  finisher: Object.freeze(["staggered", "finisher"] as const),
  defeated: Object.freeze(["staggered", "finisher", "defeated"] as const),
});

const wholeCount = (value: number, minimum: number) => Number.isFinite(value) ? Math.max(minimum, Math.floor(value)) : minimum;

/** Completing the target always defeats the enemy; work beyond it asks for nothing more. */
export function deriveEncounter({ exerciseId, unit, units, target }: EncounterInput): Encounter {
  const goal = wholeCount(target, 1);
  const accepted = Math.min(goal, wholeCount(units, 0));
  const maxHp = goal * HP_PER_UNIT[unit];
  const damage = accepted * HP_PER_UNIT[unit];
  const stage = stageFor(accepted, goal);
  const stride = unit === "SECONDS" ? SECONDS_PER_HIT : 1;
  // A hold that ends between two strikes still lands its final blow.
  const hits = stage === "defeated" ? Math.ceil(goal / stride) : Math.floor(accepted / stride);
  return Object.freeze({
    enemy: enemyForExercise(exerciseId), units: accepted, target: goal,
    maxHp, hp: maxHp - damage, damage, stage, hits, milestones: MILESTONES[stage],
  });
}

/** Screen-reader text for the latest milestone only; ordinary hits stay silent. */
export function encounterAnnouncement({ enemy: foe, milestones }: Encounter): string {
  switch (milestones[milestones.length - 1]) {
    case "staggered": return `${foe.name} staggered. Halfway there.`;
    case "finisher": return `${foe.name} is open to a finisher.`;
    case "defeated": return `${foe.name} defeated. Target complete.`;
    default: return "";
  }
}
