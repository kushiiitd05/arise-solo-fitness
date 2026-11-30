import { getAuthHeaders } from "@/lib/api-client";
import { supabase } from "@/lib/supabase";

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

/** Update quest progress */
export async function updateQuestProgress(userId: string, questId: string, newCurrent: number, _target: number) {
  if (!userId || userId === "local-user") return;
  const response = await fetch("/api/quests/update", {
    method: "POST",
    headers: await getAuthHeaders(),
    body: JSON.stringify({ questId, newCurrent }),
  });
  if (!response.ok) throw new Error("Could not save quest progress");
  const data = await response.json();
  const quest = data.quests?.find((item: DailyQuestItem) => item.id === questId);
  return { completed: quest?.completed ?? false };

}

/** Generate today's quests from server-side level and completion history. */
export async function generateDailyQuestsForUser(userId: string) {
  if (!userId || userId === "local-user") return;
  const response = await fetch("/api/quests/daily", { method: "POST", headers: await getAuthHeaders() });
  if (!response.ok) throw new Error("Could not prepare today's quests");
}

/** Check if the user missed yesterday's quests */
export async function checkPenaltyZone(userId: string): Promise<boolean> {
  if (!userId || userId === "local-user") return false;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yyyymmdd = yesterday.toISOString().split("T")[0];

  const { data: records, error } = await supabase
    .from("daily_quests")
    .select("id, all_completed, penalty_triggered")
    .eq("user_id", userId)
    .eq("quest_date", yyyymmdd)
    .limit(1);

  const data = records && records.length > 0 ? records[0] : null;
  if (error || !data) return false;

  if (!data.all_completed && !data.penalty_triggered) {
    await supabase.from("daily_quests").update({ penalty_triggered: true }).eq("id", data.id);
    return true;
  }
  return false;
}
