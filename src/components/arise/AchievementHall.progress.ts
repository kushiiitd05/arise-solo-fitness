import type { GameState } from "@/lib/gameReducer";
import { REWARD_CHAPTERS } from "@/lib/content/storyCatalogue";

export type AchievementCategory = "FITNESS" | "SOCIAL" | "COLLECTION";
export type AchievementRarity = "COMMON" | "UNCOMMON" | "RARE" | "EPIC" | "LEGENDARY";

/** Null means the app keeps no data that could measure this achievement. */
type Measure = { current: number; target: number; unit: string } | null;

interface Definition {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  rarity: AchievementRarity;
  measure: (state: GameState) => Measure;
}

export interface AchievementStatus extends Omit<Definition, "measure"> {
  completed: boolean;
  /** 0-100, or null when untracked. */
  progress: number | null;
  detail: string;
}

const untracked = (): Measure => null;
const bestStreak = (state: GameState) => Math.max(state.stats.currentStreak ?? 0, state.stats.longestStreak ?? 0);
const streak = (target: number) => (state: GameState): Measure => ({ current: bestStreak(state), target, unit: "days" });

function bestPushUpSession(state: GameState): Measure {
  const reps = state.workoutHistory.filter(entry => /push[\s-]?ups?/i.test(entry.exerciseName)).map(entry => entry.reps);
  return reps.length ? { current: Math.max(...reps), target: 100, unit: "reps in your best recorded session" } : null;
}

const DEFINITIONS: readonly Definition[] = [
  { id: "a1", name: "First blood", description: "Complete your first workout session.", category: "FITNESS", rarity: "COMMON",
    measure: s => ({ current: s.stats.totalWorkouts ?? 0, target: 1, unit: "workouts" }) },
  { id: "a2", name: "Iron will", description: "Reach a 7-day training streak.", category: "FITNESS", rarity: "RARE", measure: streak(7) },
  { id: "a3", name: "Shadow protocol", description: "Complete 100 push-ups in a single session.", category: "FITNESS", rarity: "UNCOMMON", measure: bestPushUpSession },
  { id: "a4", name: "Century runner", description: "Accumulate 100 km of cardio in total.", category: "FITNESS", rarity: "EPIC", measure: untracked },
  { id: "a5", name: "Monarch's discipline", description: "Reach a 30-day training streak.", category: "FITNESS", rarity: "LEGENDARY", measure: streak(30) },
  { id: "a6", name: "Guild initiate", description: "Join a hunter guild.", category: "SOCIAL", rarity: "COMMON", measure: untracked },
  { id: "a7", name: "Comrades in arms", description: "Complete a group dungeon with 3 or more hunters.", category: "SOCIAL", rarity: "UNCOMMON", measure: untracked },
  { id: "a8", name: "Guild master", description: "Found your own hunter guild.", category: "SOCIAL", rarity: "RARE", measure: untracked },
  { id: "a9", name: "The network", description: "Add 10 hunters as friends.", category: "SOCIAL", rarity: "COMMON", measure: untracked },
  { id: "a10", name: "First shadow", description: "Extract your first shadow soldier.", category: "COLLECTION", rarity: "UNCOMMON",
    measure: s => ({ current: s.shadows.length, target: 1, unit: "shadows" }) },
  { id: "a11", name: "Shadow monarch", description: "Extract 10 shadow soldiers into your army.", category: "COLLECTION", rarity: "LEGENDARY",
    measure: s => ({ current: s.shadows.length, target: 10, unit: "shadows" }) },
  { id: "a12", name: "Archive reader", description: "Mark your first chapter reward as read.", category: "COLLECTION", rarity: "COMMON",
    measure: s => ({ current: s.chapters.filter(c => c.readAt).length, target: 1, unit: "chapters read" }) },
  { id: "a13", name: "Lore keeper", description: "Earn every chapter reward.", category: "COLLECTION", rarity: "RARE",
    measure: s => ({ current: s.chapters.filter(c => c.unlocked).length, target: REWARD_CHAPTERS.length, unit: "chapters earned" }) },
];

/** Derived from saved hunter state only; grants nothing. */
export function achievementStatuses(state: GameState): AchievementStatus[] {
  return DEFINITIONS.map(({ measure, ...definition }) => {
    const value = measure(state);
    if (!value) return { ...definition, completed: false, progress: null, detail: "Not tracked yet" };
    const current = Math.max(0, Math.min(value.current, value.target));
    return {
      ...definition,
      completed: current >= value.target,
      progress: Math.floor((current / value.target) * 100),
      detail: `${Math.floor(current)} / ${value.target} ${value.unit}`,
    };
  });
}
