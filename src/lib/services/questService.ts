import { getAuthHeaders } from "@/lib/api-client";

export interface DailyQuestItem {
  id: string;
  name: string;
  icon: string;
  type: string;
  target: number;
  current: number;
  xp_reward: number;
  completed: boolean;
  difficulty?: "EASY" | "NORMAL" | "HARD";
}

/** Load today's quests, generating a missing day through the authenticated route. */
export async function getDailyQuests(userId: string) {
  if (!userId || userId === "local-user") return { quests: [], rowId: null };
  const headers = await getAuthHeaders();
  let response = await fetch("/api/quests/daily", { headers });
  if (!response.ok) throw new Error("Could not load daily quests");
  let result = await response.json();
  if (result.generated === false) {
    const generated = await fetch("/api/quests/daily", { method: "POST", headers });
    if (!generated.ok) throw new Error("Could not prepare today's quests");
    response = await fetch("/api/quests/daily", { headers });
    if (!response.ok) throw new Error("Could not load daily quests");
    result = await response.json();
  }
  return { quests: Array.isArray(result.quests) ? result.quests as DailyQuestItem[] : [], rowId: result.rowId ?? null };
}

/** Generate today's quests from server-side level and completion history. */
export async function generateDailyQuestsForUser(userId: string) {
  if (!userId || userId === "local-user") return;
  const response = await fetch("/api/quests/daily", { method: "POST", headers: await getAuthHeaders() });
  if (!response.ok) throw new Error("Could not prepare today's quests");
}

/**
 * Ask the server whether yesterday's quests were missed. The server records the
 * notice once and it is informational only: no XP, level or stat is removed.
 */
export async function checkPenaltyZone(userId: string): Promise<boolean> {
  if (!userId || userId === "local-user") return false;
  try {
    const response = await fetch("/api/quests/penalty", { method: "POST", headers: await getAuthHeaders() });
    if (!response.ok) return false;
    const result = await response.json();
    return result?.penalty === true;
  } catch {
    return false;
  }
}
