import { getAuthHeaders } from "@/lib/api-client";
import type { WorkoutUnit } from "@/lib/game/workoutCatalog";
import type { DailyQuestItem } from "@/lib/services/questService";

export interface WorkoutSessionInput {
  exerciseId: string;
  unit: WorkoutUnit;
  /** Accepted reps, or seconds for a timed hold. */
  units: number;
  /** Created once at workout start and reused on every retry of this session. */
  requestId: string;
  activeSeconds: number;
}

export interface WorkoutSessionResult {
  xpAwarded: number;
  unitsAccepted: number;
  capped: boolean;
  alreadyAwarded: boolean;
  questXp: number;
  quests: DailyQuestItem[];
  allCompleted: boolean;
  chaptersUnlocked: number | null;
  chapterNewlyUnlocked: boolean;
  levelsGained: number;
  newLevel: number;
  prevLevel: number;
  newRank: string;
  prevRank: string;
  statPointsAwarded: number;
  newXp: number;
}

/** Save one workout session; the server computes the XP. Returns null if nothing was saved. */
export async function saveWorkoutSession(userId: string, input: WorkoutSessionInput): Promise<WorkoutSessionResult | null> {
  if (!userId || userId === "local-user") return null;
  const work = input.unit === "SECONDS" ? { durationSeconds: input.units } : { acceptedReps: input.units };
  try {
    const response = await fetch("/api/xp/award", {
      method: "POST", headers: await getAuthHeaders(),
      body: JSON.stringify({ exerciseId: input.exerciseId, ...work, requestId: input.requestId, activeSeconds: input.activeSeconds }),
    });
    if (!response.ok) return null;
    const r = await response.json();
    return {
      xpAwarded: Number(r.xpAwarded) || 0, unitsAccepted: Number(r.unitsAccepted) || 0,
      capped: r.capped === true, alreadyAwarded: r.alreadyAwarded === true,
      questXp: Number(r.questXp) || 0, quests: Array.isArray(r.quests) ? r.quests : [],
      allCompleted: r.allCompleted === true,
      chaptersUnlocked: Number.isFinite(r.chapters_unlocked) ? r.chapters_unlocked : null,
      chapterNewlyUnlocked: r.chapter_newly_unlocked === true,
      levelsGained: r.levelsGained, newLevel: r.newLevel, prevLevel: r.prevLevel,
      newRank: r.newRank, prevRank: r.prevRank, statPointsAwarded: r.statPointsAwarded, newXp: r.newXp,
    };
  } catch { return null; }
}
