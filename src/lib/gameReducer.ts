import { COLORS, RANKS, RANK_COLORS } from "./constants";
import { calculateModifiedStats } from "./game/shadowSystem";
import { calculateWorkoutXp as workoutXp } from "@/lib/game/xpEngine";
import { REWARD_CHAPTERS } from "@/lib/content/storyCatalogue";
import { earnedCount, unlockedChapters } from "@/lib/content/rewardProgress";
import type { TrackableQuestType } from "@/lib/game/workoutCatalog";

// ────────────────────────────────────────────
// TYPES
// ────────────────────────────────────────────

export type JobClass = "FIGHTER" | "ASSASSIN" | "TANK" | "MAGE" | "HEALER" | "NONE";

export interface UserStats {
  strength: number;
  vitality: number;
  agility: number;
  intelligence: number;
  perception: number;
  sense: number;
  availablePoints: number;
  manaSpent?: number;
  totalWorkouts: number;
  currentStreak: number;
  longestStreak: number;
  totalCalories: number;
  totalXpEarned: number;
  pvpRating: number;
  pvpWins: number;
  pvpLosses: number;
  intensityRanks?: Record<string, string>;
  trialLastFailedAt?: string | null;
}

export interface DailyQuest {
  id: string;
  name: string;
  icon: string;
  target: number;
  current: number;
  xp: number;
  completed: boolean;
  type: TrackableQuestType | "CARDIO" | "CUSTOM";
}

export interface Chapter {
  id: string;
  title: string;
  unlocked: boolean;
  rarity?: "COMMON" | "RARE" | "EPIC" | "LEGENDARY";
  /** Earned is `unlocked`. Opening the source and marking it read are separate, later states. */
  openedAt?: string;
  readAt?: string;
}

export interface Notification {
  id: string;
  type: "SYSTEM" | "QUEST" | "GUILD" | "PVP" | "ACHIEVEMENT" | "CHAPTER" | "LEVELUP" | "SHADOW";
  title: string;
  body: string;
  icon: string;
  read: boolean;
  createdAt: string;
}

export type GameState = {
  user: {
    id: string;
    username: string;
    email: string;
    avatar: string | null;
    title: string;
    level: number;
    currentXp: number;
    xpToNextLevel: number;
    rank: string;
    jobClass: string;
    createdAt: string;
    stats: UserStats;
  };
  stats: UserStats;
  dailyQuests: DailyQuest[];
  inventory: any[];
  shadows: string[];
  chapters: Chapter[];
  activeChapterId: string | null;
  achievements: any[];
  notifications: Notification[];
  workoutHistory: Array<{ id: string; xp: number; exerciseName: string; reps: number; completedAt: string }>;
  guild: any | null;
  isPenaltyZone: boolean;
};

// ────────────────────────────────────────────
// XP & RANK ENGINE
// ────────────────────────────────────────────

export const xpForLevel = (lvl: number) => Math.floor(1000 * Math.pow(lvl, 1.35));

export const rankAtLevel = (level: number): string => {
  if (level >= 80) return "S";
  if (level >= 60) return "A";
  if (level >= 40) return "B";
  if (level >= 20) return "C";
  if (level >= 10) return "D";
  return "E";
};

export const titleForRank = (rank: string): string => {
  const titles: Record<string, string> = {
    E: "E-Rank Hunter", D: "D-Rank Hunter", C: "C-Rank Hunter",
    B: "B-Rank Hunter", A: "A-Rank Hunter", S: "Shadow Monarch",
  };
  return titles[rank] || "Hunter";
};

export const calculateWorkoutXp = (params: {
  reps: number; sets: number; difficultyMultiplier: number;
  streakDays: number; arVerified: boolean;
}): number => {
  return workoutXp(params);
};

// ────────────────────────────────────────────
// DAILY QUEST GENERATOR
// ────────────────────────────────────────────

export const generateDailyQuests = (level = 1): DailyQuest[] => {
  const base = Math.max(1, Math.floor(level / 5));
  return [
    { id: "dq1", name: "Push-ups",     icon: "💪", target: 50 + base * 10, current: 0, xp: 200 + level * 10, completed: false, type: "PUSHUP"  },
    { id: "dq2", name: "Squats",        icon: "🦵", target: 50 + base * 10, current: 0, xp: 200 + level * 10, completed: false, type: "SQUAT"   },
    { id: "dq3", name: "Sit-ups",       icon: "🔥", target: 50 + base * 10, current: 0, xp: 200 + level * 10, completed: false, type: "SITUP"   },
    { id: "dq4", name: "Running (km)",  icon: "🏃", target: 3 + base,       current: 0, xp: 300 + level * 15, completed: false, type: "CARDIO"  },
  ];
};

// ────────────────────────────────────────────
// INITIAL STATE
// ────────────────────────────────────────────

const defaultStats: UserStats = {
  strength: 10, vitality: 10, agility: 10,
  intelligence: 10, perception: 10, sense: 10,
  availablePoints: 0,
  manaSpent: 0,
  totalWorkouts: 0, currentStreak: 0, longestStreak: 0,
  totalCalories: 0, totalXpEarned: 0,
  pvpRating: 1000, pvpWins: 0, pvpLosses: 0,
};

export const initialState: GameState = {
  user: {
    id: "",
    username: "Shadow Hunter",
    email: "",
    avatar: null,
    title: "E-Rank Hunter",
    level: 1,
    currentXp: 0,
    xpToNextLevel: xpForLevel(1),
    rank: "E",
    jobClass: "NONE",
    createdAt: new Date().toISOString(),
    stats: { ...defaultStats },
  },
  stats: { ...defaultStats },
  dailyQuests: generateDailyQuests(1),
  inventory: [],
  shadows: [],
  chapters: REWARD_CHAPTERS.map(({ id, title, rarity }) => ({ id, title, rarity, unlocked: id === "1" })),
  activeChapterId: null,
  achievements: [],
  notifications: [],
  workoutHistory: [],
  guild: null,
  isPenaltyZone: false,
};

// ────────────────────────────────────────────
// ACTIONS
// ────────────────────────────────────────────

type Action =
  | { type: "AWAKEN"; payload: { username: string; jobClass: string; id?: string } }
  | { type: "SET_USER"; payload: Partial<GameState["user"]> }
  | { type: "SET_DATA"; payload: Partial<GameState> }
  | { type: "ADD_XP"; payload: number }
  | { type: "COMPLETE_WORKOUT"; payload: { xpEarned: number; exerciseName?: string; reps?: number } }
  | { type: "UPDATE_QUEST"; payload: { questId: string; increment: number } }
  | { type: "ALLOCATE_STAT"; payload: keyof Pick<UserStats, "strength"|"vitality"|"agility"|"intelligence"|"perception"|"sense"> }
  | { type: "EXTRACT_SHADOW"; payload: string }
  | { type: "SELECT_CHAPTER"; payload: string }
  | { type: "UNLOCK_CHAPTER"; payload: string }
  | { type: "CLOSE_READER" }
  | { type: "OPEN_CHAPTER"; payload: { id: string; at: string } }
  | { type: "MARK_CHAPTER_READ"; payload: { id: string; at: string } }
  | { type: "TRIGGER_PENALTY" }
  | { type: "CLEAR_PENALTY" }
  | { type: "ADD_NOTIFICATION"; payload: Omit<Notification, "id" | "createdAt" | "read"> }
  | { type: "DISMISS_NOTIFICATION"; payload: string }
  | { type: "SET_DAILY_QUESTS"; payload: any[] }
  | { type: "ENTER_PENALTY_ZONE" }
  | { type: "USE_MANA"; payload: number };

// ────────────────────────────────────────────
// HELPERS
// ────────────────────────────────────────────

export const availableMana = (state: Pick<GameState, "user" | "stats">): number =>
  Math.max(0, state.user.level * state.stats.intelligence - (state.stats.manaSpent ?? 0));

function updateChapter(state: GameState, id: string, update: (chapter: Chapter) => Chapter): GameState {
  const chapters = state.chapters.map(chapter => chapter.id === id ? update(chapter) : chapter);
  return chapters.some((chapter, index) => chapter !== state.chapters[index]) ? { ...state, chapters } : state;
}

// ────────────────────────────────────────────
// REDUCER
// ────────────────────────────────────────────

export function gameReducer(state: GameState, action: Action): GameState {
  switch (action.type) {

    case "AWAKEN": {
      const rank = rankAtLevel(1);
      return {
        ...state,
        user: {
          ...state.user,
          ...(action.payload.id ? { id: action.payload.id } : {}),
          username: action.payload.username,
          jobClass: action.payload.jobClass,
          rank, title: titleForRank(rank),
          xpToNextLevel: xpForLevel(1),
        },
        dailyQuests: generateDailyQuests(1),
      };
    }

    case "SET_DATA": {
      const stats = { ...state.user.stats, ...(action.payload.user?.stats ?? {}), ...(action.payload.stats ?? {}) };
      return { ...state, ...action.payload, user: { ...state.user, ...action.payload.user, stats }, stats };
    }
    case "SET_USER": {
      const stats = { ...state.user.stats, ...(action.payload.stats ?? {}) };
      return { ...state, user: { ...state.user, ...action.payload, stats }, stats };
    }

    case "SET_DAILY_QUESTS": {
      const mapped = (action.payload || []).map((q: any) => ({
        id: q.id,
        name: q.name,
        icon: q.icon || "💪",
        target: q.target,
        current: q.current || 0,
        xp: q.xp_reward ?? q.xp ?? 100,
        completed: q.completed || false,
        type: q.type || "CUSTOM",
      }));
      return { ...state, dailyQuests: mapped };
    }

    case "ADD_XP":
    case "COMPLETE_WORKOUT": {
      const xpAmount = action.type === "COMPLETE_WORKOUT" ? action.payload.xpEarned : action.payload;
      if (!Number.isSafeInteger(xpAmount) || xpAmount <= 0 || xpAmount > 100_000) return state;
      let xp = state.user.currentXp + xpAmount;
      let level = state.user.level;
      let statPointsToAward = 0;
      while (xp >= xpForLevel(level)) { xp -= xpForLevel(level); level++; statPointsToAward += 3; }
      const totalXpAfter = state.user.stats.totalXpEarned + xpAmount;
      // XP establishes eligibility. Only a successful rank trial changes the saved rank.
      const rank = state.user.rank;
      const rankChanged = rank !== state.user.rank;
      const newStats: UserStats = {
        ...state.user.stats,
        availablePoints: state.user.stats.availablePoints + statPointsToAward,
        totalWorkouts: action.type === "COMPLETE_WORKOUT" ? state.user.stats.totalWorkouts + 1 : state.user.stats.totalWorkouts,
        totalXpEarned: totalXpAfter,
        intensityRanks: (typeof action.payload === 'object' && 'intensityRank' in action.payload && action.payload.intensityRank) ? {
          ...(state.user.stats.intensityRanks || {}),
          [(action.payload as any).exerciseName || "Workout"]: (action.payload as any).intensityRank
        } : state.user.stats.intensityRanks,
      };
      const notification: Notification | null = level > state.user.level ? {
        id: `levelup-${Date.now()}`, type: "LEVELUP",
        title: rankChanged ? "RANK ADVANCEMENT" : `LEVEL UP! -> ${level}`,
        body: rankChanged ? `Hunter rank advanced to Rank ${rank}` : `${statPointsToAward} stat points awarded.`,
        icon: rankChanged ? "⬆️" : "✨", read: false, createdAt: new Date().toISOString(),
      } : null;
      const newHistory = action.type === "COMPLETE_WORKOUT" ? [
        { id: `wh-${Date.now()}`, xp: xpAmount, exerciseName: action.payload.exerciseName || "Workout", reps: action.payload.reps || 0, completedAt: new Date().toISOString() },
        ...state.workoutHistory.slice(0, 49),
      ] : state.workoutHistory;
      return {
        ...state,
        user: { ...state.user, currentXp: xp, xpToNextLevel: xpForLevel(level), level, rank, title: titleForRank(rank), stats: newStats },
        stats: newStats,
        workoutHistory: newHistory,
        notifications: notification ? [notification, ...state.notifications] : state.notifications,
      };
    }

    case "UPDATE_QUEST": {
      if (!Number.isFinite(action.payload.increment) || action.payload.increment < 0) return state;
      const updatedQuests = state.dailyQuests.map(q => {
        if (q.id !== action.payload.questId || q.completed) return q;
        const newCurrent = Math.min(q.current + action.payload.increment, q.target);
        return { ...q, current: newCurrent, completed: newCurrent >= q.target };
      });
      const allDone = updatedQuests.length > 0 && updatedQuests.every(q => q.completed);
      const wasAllDone = state.dailyQuests.every(q => q.completed);
      const cleared = allDone && !wasAllDone;
      const bonus = cleared ? updatedQuests.reduce((sum, quest) => sum + Math.max(0, quest.xp || 0), 0) : 0;
      // Sandbox rule matches the server: one chapter per newly cleared plan.
      const chapters = cleared ? unlockedChapters(state.chapters, earnedCount(state.chapters) + 1) : state.chapters;
      const next = { ...state, dailyQuests: updatedQuests, chapters };
      return bonus > 0 ? gameReducer(next, { type: "ADD_XP", payload: bonus }) : next;
    }

    case "ALLOCATE_STAT": {
      if (state.user.stats.availablePoints <= 0) return state;
      const newStats: UserStats = { ...state.user.stats, [action.payload]: (state.user.stats[action.payload] as number) + 1, availablePoints: state.user.stats.availablePoints - 1 };
      return { ...state, user: { ...state.user, stats: newStats }, stats: newStats };
    }

    case "EXTRACT_SHADOW":
      if (state.shadows.includes(action.payload)) return state;
      return { ...state, shadows: [...state.shadows, action.payload] };

    case "SELECT_CHAPTER":   return { ...state, activeChapterId: action.payload };
    case "UNLOCK_CHAPTER":   return { ...state, chapters: state.chapters.map(c => c.id === action.payload ? { ...c, unlocked: true } : c) };
    case "CLOSE_READER":     return { ...state, activeChapterId: null };
    case "OPEN_CHAPTER":
      return updateChapter(state, action.payload.id, chapter =>
        chapter.unlocked && !chapter.openedAt ? { ...chapter, openedAt: action.payload.at } : chapter);
    case "MARK_CHAPTER_READ":
      return updateChapter(state, action.payload.id, chapter =>
        chapter.unlocked && chapter.openedAt && !chapter.readAt ? { ...chapter, readAt: action.payload.at } : chapter);

    case "USE_MANA": {
      const cost = action.payload;
      if (!Number.isSafeInteger(cost) || cost <= 0 || cost > availableMana(state)) return state;
      const stats: UserStats = { ...state.stats, manaSpent: (state.stats.manaSpent ?? 0) + cost };
      return { ...state, user: { ...state.user, stats }, stats };
    }

    case "TRIGGER_PENALTY":  return { ...state, isPenaltyZone: true };
    case "CLEAR_PENALTY":    return { ...state, isPenaltyZone: false };

    case "ADD_NOTIFICATION":
      return { ...state, notifications: [{ ...action.payload, id: `notif-${Date.now()}`, createdAt: new Date().toISOString(), read: false }, ...state.notifications.slice(0, 19)] };

    case "DISMISS_NOTIFICATION":
      return { ...state, notifications: state.notifications.filter(n => n.id !== action.payload) };

    default:
      return state;
  }
}

export const getActiveStats = (state: GameState) => calculateModifiedStats(state);


export function calculateIntensityRank(reps: number, flawlessReps: number): "S" | "A" | "B" | "C" | "D" {
  if (reps === 0) return "D";
  const ratio = flawlessReps / reps;
  if (ratio >= 0.95) return "S";
  if (ratio >= 0.8) return "A";
  if (ratio >= 0.6) return "B";
  if (ratio >= 0.40) return "C";
  return "D";
}
