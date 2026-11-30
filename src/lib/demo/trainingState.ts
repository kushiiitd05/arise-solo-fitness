import { initialState, type GameState } from "@/lib/gameReducer";

export const DEMO_STORAGE_KEY = "arise_training_demo_v1";

/** Fictional, isolated sample data. This identity never authenticates an API call. */
export function createTrainingState(): GameState {
  const stats = { ...initialState.stats, strength: 18, vitality: 14, agility: 16,
    intelligence: 12, perception: 14, sense: 11, availablePoints: 3,
    totalWorkouts: 8, currentStreak: 3, longestStreak: 3, totalXpEarned: 760 };
  return {
    ...initialState,
    user: { ...initialState.user, id: "local-user", username: "Demo Hunter",
      title: "E-Rank Hunter", jobClass: "FIGHTER", currentXp: 760, stats },
    stats,
    dailyQuests: [
      { id: "demo-pushups", name: "Push-ups", icon: "💪", target: 10, current: 6, xp: 120, completed: false, type: "PUSHUP" },
      { id: "demo-squats", name: "Squats", icon: "🦵", target: 10, current: 0, xp: 120, completed: false, type: "SQUAT" },
      { id: "demo-situps", name: "Sit-ups", icon: "🔥", target: 10, current: 0, xp: 120, completed: false, type: "SITUP" },
    ],
    notifications: [], workoutHistory: [],
  };
}

export function readTrainingState(raw: string | null): GameState {
  const fallback = createTrainingState();
  if (!raw) return fallback;
  try {
    const saved = JSON.parse(raw) as GameState;
    // Restore only this sandbox's state; never load cloud identities here.
    if (saved.user?.id !== "local-user" || !Array.isArray(saved.dailyQuests)
      || !Array.isArray(saved.workoutHistory) || !saved.stats
      || !Number.isFinite(saved.user.currentXp) || !Number.isFinite(saved.user.level)) return fallback;
    return { ...fallback, ...saved, notifications: [], user: { ...saved.user, id: "local-user" } };
  } catch { return fallback; }
}
