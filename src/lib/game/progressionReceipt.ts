import type { GameState } from "@/lib/gameReducer";
import { nextRankInfo, xpForLevel, type HunterRank } from "./xpEngine";

const RANKS: readonly string[] = ["E", "D", "C", "B", "A", "S", "NATIONAL"];
export const MAX_VISIBLE_XP_FILLS = 8;

/** A detached presentation snapshot. It never carries a dispatcher or cloud client. */
export interface ProgressionSnapshot {
  readonly level: number;
  readonly currentXp: number;
  readonly totalXpEarned: number;
  readonly availablePoints: number;
  readonly rank: HunterRank;
  readonly dailyQuestCount: number;
  readonly dailyQuestsCompleted: number;
  readonly dailyQuestKey: string;
  readonly chaptersUnlocked: number;
}

export interface XpFill {
  readonly level: number;
  readonly fromXp: number;
  readonly toXp: number;
  readonly required: number;
  readonly completed: boolean;
}

export interface ProgressionReceiptOptions {
  readonly id: string;
  readonly workoutXp: number;
  readonly questXp: number;
  /** Absolute count returned by the server, when the local chapter map is stale. */
  readonly chaptersUnlocked?: number;
}

export interface ProgressionReceipt {
  readonly id: string;
  readonly eventId: string;
  readonly before: ProgressionSnapshot;
  readonly after: ProgressionSnapshot;
  readonly workoutXp: number;
  readonly questXp: number;
  readonly xpEarned: number;
  readonly levelsGained: number;
  readonly statPointsGained: number;
  readonly newTrialRank: HunterRank | null;
  readonly dailyCleared: boolean;
  readonly chaptersGained: number;
  readonly fills: readonly XpFill[];
  /** Completed intermediate bars omitted from a large multi-level summary. */
  readonly omittedLevels: number;
}

function requireInteger(value: number, name: string, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum) throw new RangeError(`Invalid progression ${name}`);
}

function validateSnapshot(snapshot: ProgressionSnapshot) {
  if (!snapshot || typeof snapshot !== "object") throw new RangeError("Invalid progression snapshot");
  requireInteger(snapshot.level, "level", 1);
  requireInteger(snapshot.currentXp, "current XP");
  requireInteger(snapshot.totalXpEarned, "total XP");
  requireInteger(snapshot.availablePoints, "stat points");
  requireInteger(snapshot.dailyQuestCount, "daily quest count");
  requireInteger(snapshot.dailyQuestsCompleted, "completed quest count");
  requireInteger(snapshot.chaptersUnlocked, "chapter count");
  const required = xpForLevel(snapshot.level);
  if (!Number.isSafeInteger(required) || required <= 0 || snapshot.currentXp >= required
      || snapshot.totalXpEarned < snapshot.currentXp) {
    throw new RangeError("Progression XP must be normalized within its saved level");
  }
  if (!RANKS.includes(snapshot.rank) || typeof snapshot.dailyQuestKey !== "string"
      || snapshot.dailyQuestsCompleted > snapshot.dailyQuestCount) {
    throw new RangeError("Invalid progression rank or daily quests");
  }
}

/** Read only committed game state; capture it before applying the reward as well. */
export function snapshotProgression(state: GameState): ProgressionSnapshot {
  if (!state?.user || !state.user.stats || !Array.isArray(state.dailyQuests) || !Array.isArray(state.chapters)) {
    throw new RangeError("Invalid progression game state");
  }
  const ids = state.dailyQuests.map(quest => {
    if (typeof quest.id !== "string" || !quest.id || typeof quest.completed !== "boolean") {
      throw new RangeError("Invalid progression daily quest");
    }
    return quest.id;
  });
  if (new Set(ids).size !== ids.length) throw new RangeError("Duplicate progression daily quest IDs");
  const snapshot: ProgressionSnapshot = {
    level: state.user.level,
    currentXp: state.user.currentXp,
    totalXpEarned: state.user.stats.totalXpEarned,
    availablePoints: state.user.stats.availablePoints,
    rank: state.user.rank as HunterRank,
    dailyQuestCount: state.dailyQuests.length,
    dailyQuestsCompleted: state.dailyQuests.filter(quest => quest.completed).length,
    dailyQuestKey: JSON.stringify(ids.sort()),
    chaptersUnlocked: state.chapters.filter(chapter => chapter.unlocked).length,
  };
  validateSnapshot(snapshot);
  return Object.freeze(snapshot);
}

function trialAvailable(snapshot: ProgressionSnapshot) {
  const info = nextRankInfo(snapshot.rank);
  return info.nextRank && snapshot.level >= info.levelThreshold && snapshot.totalXpEarned >= info.xpThreshold
    ? info.nextRank : null;
}

function fill(level: number, fromXp: number, toXp: number): XpFill {
  const required = xpForLevel(level);
  return Object.freeze({ level, fromXp, toXp, required, completed: toXp === required });
}

/**
 * Describe a committed transition without granting any reward. The named reward
 * amounts come from the transaction; absolute totals may include concurrent XP.
 * Invalid/stale transitions throw so callers can skip the animation safely.
 */
export function createProgressionReceipt(
  beforeSnapshot: ProgressionSnapshot,
  afterSnapshot: ProgressionSnapshot,
  options: ProgressionReceiptOptions,
): ProgressionReceipt {
  validateSnapshot(beforeSnapshot);
  validateSnapshot(afterSnapshot);
  if (!options || typeof options.id !== "string" || !options.id.trim()) throw new RangeError("A progression event ID is required");
  requireInteger(options.workoutXp, "workout reward");
  requireInteger(options.questXp, "daily reward");
  const xpEarned = options.workoutXp + options.questXp;
  requireInteger(xpEarned, "combined reward");
  if (options.chaptersUnlocked !== undefined) requireInteger(options.chaptersUnlocked, "server chapter count");
  const before = Object.freeze({ ...beforeSnapshot });
  const after = Object.freeze({ ...afterSnapshot, chaptersUnlocked: options.chaptersUnlocked ?? afterSnapshot.chaptersUnlocked });
  const levelsGained = after.level - before.level;
  const totalXpGained = after.totalXpEarned - before.totalXpEarned;
  if (levelsGained < 0 || totalXpGained < 0 || (levelsGained === 0 && after.currentXp < before.currentXp)
      || (levelsGained > 0 && totalXpGained === 0) || xpEarned > totalXpGained) {
    throw new RangeError("Progression snapshots must not move backward or overstate a saved reward");
  }
  if (after.chaptersUnlocked < before.chaptersUnlocked) throw new RangeError("Progression chapter count cannot decrease");
  // Reject mismatched snapshots rather than animate a level jump that the saved
  // XP did not fund. Bound this diagnostic work even for malformed input.
  if (levelsGained > 10_000) throw new RangeError("Progression transition is too large to present");
  let traversedXp = after.currentXp - before.currentXp;
  for (let level = before.level; level < after.level; level++) traversedXp += xpForLevel(level);
  if (!Number.isSafeInteger(traversedXp) || traversedXp !== totalXpGained) {
    throw new RangeError("Progression level bars must match the saved XP change");
  }

  const fills: XpFill[] = [];
  let omittedLevels = 0;
  if (levelsGained === 0) {
    if (after.currentXp > before.currentXp) fills.push(fill(before.level, before.currentXp, after.currentXp));
  } else {
    const visibleCompleted = Math.min(levelsGained, MAX_VISIBLE_XP_FILLS - 1);
    for (let index = 0; index < visibleCompleted; index++) {
      const level = before.level + index;
      fills.push(fill(level, index === 0 ? before.currentXp : 0, xpForLevel(level)));
    }
    omittedLevels = levelsGained - visibleCompleted;
    // Keep the saved final level even when its progress is exactly zero.
    fills.push(fill(after.level, 0, after.currentXp));
  }
  const newTrial = trialAvailable(after);
  const oldTrial = trialAvailable(before);
  const afterDailyCleared = after.dailyQuestCount > 0 && after.dailyQuestsCompleted === after.dailyQuestCount;
  const beforeDailyCleared = before.dailyQuestKey === after.dailyQuestKey && before.dailyQuestCount > 0
    && before.dailyQuestsCompleted === before.dailyQuestCount;
  return Object.freeze({
    id: options.id, eventId: options.id, before, after,
    workoutXp: options.workoutXp, questXp: options.questXp, xpEarned, levelsGained,
    statPointsGained: Math.max(0, after.availablePoints - before.availablePoints),
    newTrialRank: newTrial !== oldTrial ? newTrial : null,
    dailyCleared: afterDailyCleared && !beforeDailyCleared,
    chaptersGained: after.chaptersUnlocked - before.chaptersUnlocked,
    fills: Object.freeze(fills), omittedLevels,
  });
}
