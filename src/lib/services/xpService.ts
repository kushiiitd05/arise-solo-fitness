import { supabase } from "@/lib/supabase";
import { getAuthHeaders } from "@/lib/api-client";

export interface LevelUpResult {
  levelsGained: number;
  newLevel: number;
  prevLevel: number;
  newRank: string;
  prevRank: string;
  rankPromoted: boolean;
  statPointsAwarded: number;
  newXp: number;
}

/** Save a self-reported workout reward once through the authenticated transaction. */
export async function awardXp(userId: string, xpAmount: number, requestId = crypto.randomUUID()): Promise<LevelUpResult | null> {
  if (!userId || userId === "local-user" || !Number.isSafeInteger(xpAmount) || xpAmount <= 0 || xpAmount > 100_000) return null;
  try {
    const response = await fetch("/api/xp/award", {
      method: "POST", headers: await getAuthHeaders(),
      body: JSON.stringify({ amount: xpAmount, requestId }),
    });
    if (!response.ok) return null;
    const result = await response.json();
    return { levelsGained: result.levelsGained, newLevel: result.newLevel,
      prevLevel: result.prevLevel, newRank: result.newRank, prevRank: result.prevRank,
      rankPromoted: false, statPointsAwarded: result.statPointsAwarded, newXp: result.newXp };
  } catch { return null; }
}

/** Log a completed workout to the DB */
export async function logWorkout(params: {
  userId: string;
  exerciseName: string;
  sets: number;
  reps: number;
  durationSeconds: number;
  xpEarned: number;
  arVerified: boolean;
}) {
  if (!params.userId || params.userId === "local-user") return false;
  const { error } = await supabase.from("workout_logs").insert({
    user_id: params.userId,
    exercise_name: params.exerciseName,
    sets: params.sets,
    reps: params.reps,
    duration_seconds: params.durationSeconds,
    xp_earned: params.xpEarned,
    ar_verified: params.arVerified,
    started_at: new Date(Date.now() - params.durationSeconds * 1000).toISOString(),
    completed_at: new Date().toISOString(),
    status: "COMPLETED",
  });
  if (error) console.error("[xpService] logWorkout error:", error);
  return !error;
}
