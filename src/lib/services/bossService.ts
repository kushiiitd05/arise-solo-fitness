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

/** Deal damage to the boss */
export async function dealDamage(
  bossId: string,
  userId: string,
  damage: number
): Promise<{ newHp: number; damageDealt: number; bossDefeated: boolean }> {
  if (!userId || userId === "local-user" || !bossId) return { newHp: 0, damageDealt: 0, bossDefeated: false };
  if (!Number.isFinite(damage) || damage <= 0) return { newHp: 0, damageDealt: 0, bossDefeated: false };
  try {
    const response = await fetch("/api/boss/damage", {
      method: "POST", headers: await getAuthHeaders(),
      body: JSON.stringify({ bossId, damage: Math.min(1000, Math.floor(damage)) }),
    });
    if (!response.ok) throw new Error("Could not record boss damage");
    return await response.json();
  } catch (error) {
    console.error("[bossService] dealDamage error:", error);
    return { newHp: 0, damageDealt: 0, bossDefeated: false };
  }

}

/** Award XP and chapter unlock for a raid kill. Returns boss/complete response (chapter_newly_unlocked). */
export async function awardRaidReward(
  userId: string,
  _xp: number,
  bossId?: string
): Promise<{ chapter_newly_unlocked: boolean; chapters_unlocked: number } | null> {
  if (!userId || userId === "local-user" || !bossId) return null;
  try {
    // XP comes from the server's boss record and commits with the one-time token claim.
    const response = await fetch("/api/boss/complete", {
      method: "POST", headers: await getAuthHeaders(),
      body: JSON.stringify({ bossId }),
    });
    if (!response.ok) return null;
    const result = await response.json();
    return {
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

/** Spawn a new boss */
export async function spawnDailyBoss(_userLevel: number): Promise<WorldBoss | null> {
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
