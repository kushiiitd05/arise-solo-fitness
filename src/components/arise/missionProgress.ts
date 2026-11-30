import type { DailyQuest } from "@/lib/gameReducer";

/** Normalize both database quest types and older locally generated quest names. */
export function questExerciseType(quest: { name: string; type: string }): "PUSHUP" | "SQUAT" | "SITUP" | null {
  const type = `${quest.type} ${quest.name}`.toUpperCase().replace(/[^A-Z]/g, "");
  if (type.includes("PUSHUP")) return "PUSHUP";
  if (type.includes("SQUAT")) return "SQUAT";
  if (type.includes("SITUP")) return "SITUP";
  return null;
}

export function questProgress(quest: Pick<DailyQuest, "current" | "target" | "completed">): number {
  if (quest.completed) return 100;
  if (!Number.isFinite(quest.target) || quest.target <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((quest.current || 0) / quest.target) * 100)));
}

export function nextWorkoutQuest(quests: DailyQuest[]): DailyQuest | undefined {
  return quests.find(quest => !quest.completed && questProgress(quest) < 100 && questExerciseType(quest));
}
