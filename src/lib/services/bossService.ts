import { getAuthHeaders } from "@/lib/api-client";
import { supabase } from "../supabase";

/** XP awarded for killing a world boss, keyed by boss rank */
export const BOSS_RANK_XP: Record<string, number> = {
  E: 200,
  D: 500,
  C: 1_000,
  B: 2_000,
  A: 5_000,
  S: 10_000,
  MONARCH: 10_000,
};

export interface WorldBoss {
  id: string;
  name: string;
  max_hp: number;
  current_hp: number;
  participants: number;
  expires_at: string;
}

/** Fetch the currently active world boss (alive + not expired) */
export async function getActiveBoss(): Promise<WorldBoss | null> {
  try {
    const { data, error } = await supabase
      .from("world_bosses")
      .select("*")
      .gt("expires_at", new Date().toISOString())
      .gt("current_hp", 0)
      .order("created_at", { ascending: false })
      .limit(1);

    if (error) {
      console.error("[bossService] Failed to load boss:", error.message);
      return null;
    }
    return data && data.length > 0 ? data[0] : null;
  } catch (e) {
    console.error("[bossService] getActiveBoss error:", e);
    return null;
  }
}

/** Subscribe to live boss HP/participant updates */
export function subscribeToBossUpdates(
  bossId: string,
  onUpdate: (boss: Partial<WorldBoss>) => void
) {
  if (!bossId) return { unsubscribe: () => {} };
  return supabase
    .channel(`boss-${bossId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "world_bosses",
        filter: `id=eq.${bossId}`,
      },
      (payload) => {
        onUpdate(payload.new as Partial<WorldBoss>);
      }
    )
    .subscribe();
}

export interface RaidClaimable {
  bossId: string;
  name: string;
  xpReward: number;
  damageDealt: number;
}

export interface RaidStatus {
  boss: (WorldBoss & { xp_reward?: number }) | null;
  myDamage: number;
  claimable: RaidClaimable[];
  damagePerXp: number;
  maxSessionDamage: number;
  minLevel: number;
}

/** Server-confirmed raid reward. XP, tokens and level come from the claim transaction. */
export interface RaidReward {
  xpEarned: number;
  alreadyClaimed: boolean;
  extraction_tokens: number;
  chapter_newly_unlocked: boolean;
  chapters_unlocked: number;
  newLevel?: number;
  newXp?: number;
  xpToNextLevel?: number;
  totalXpEarned?: number;
  availableStatPoints?: number;
}

/**
 * Live raid, this hunter's damage and defeated raids left to claim.
 * Damage is never sent from the client: each saved workout session strikes
 * the active boss inside the workout transaction.
 */
export async function getRaidStatus(): Promise<RaidStatus | null> {
  try {
    const response = await fetch("/api/boss/status", { headers: await getAuthHeaders() });
    if (!response.ok) return null;
    return await response.json();
  } catch (error) {
    console.error("[bossService] getRaidStatus error:", error);
    return null;
  }
}

/** Claim one defeated raid. Every participant with recorded damage may claim once. */
export async function awardRaidReward(userId: string, bossId: string): Promise<RaidReward | null> {
  if (!userId || userId === "local-user" || !bossId) return null;
  try {
    const response = await fetch("/api/boss/complete", {
      method: "POST", headers: await getAuthHeaders(),
      body: JSON.stringify({ bossId }),
    });
    if (!response.ok) return null;
    const result = await response.json();
    return {
      ...result,
      xpEarned: Number(result.xpEarned ?? 0),
      alreadyClaimed: result.alreadyClaimed === true,
      chapter_newly_unlocked: result.chapter_newly_unlocked ?? false,
      chapters_unlocked: result.chapters_unlocked ?? 1,
    };
  } catch (error) {
    console.error("[bossService] awardRaidReward error:", error);
    return null;
  }
}

/** Check if there is an active boss currently */
export async function hasActiveBoss(): Promise<boolean> {
  const boss = await getActiveBoss();
  return !!boss;
}

/** Open today's shared raid (one per UTC day). Returns null on a resting day. */
export async function spawnDailyBoss(): Promise<WorldBoss | null> {
  try {
    const response = await fetch("/api/boss/spawn", { method: "POST", headers: await getAuthHeaders() });
    if (!response.ok) return null;
    const result = await response.json();
    return result.boss ?? null;
  } catch (error) {
    console.error("[bossService] spawnDailyBoss error:", error);
    return null;
  }
}
