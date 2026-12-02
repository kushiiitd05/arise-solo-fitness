import type { DailyQuest } from "@/lib/gameReducer";
import type { TrackableQuestType } from "@/lib/game/workoutCatalog";

// Order matters: names are normalized to letters only before matching.
const NAME_MATCHES: ReadonlyArray<readonly [string, TrackableQuestType]> = [
  ["PUSHUP", "PUSHUP"], ["SQUAT", "SQUAT"], ["SITUP", "SITUP"],
  ["BURPEE", "BURPEE"], ["LUNGE", "LUNGE"], ["PLANK", "PLANK"],
];

/** Normalize both database quest types and older locally generated quest names. */
export function questExerciseType(quest: { name: string; type: string }): TrackableQuestType | null {
  const type = `${quest.type} ${quest.name}`.toUpperCase().replace(/[^A-Z]/g, "");
  return NAME_MATCHES.find(([needle]) => type.includes(needle))?.[1] ?? null;
}

/** Timed holds are logged in seconds by the workout timer; everything else in reps. */
export function questUnitLabel(quest: { name: string; type: string }): "sec" | "reps" {
  return questExerciseType(quest) === "PLANK" ? "sec" : "reps";
}

export function questProgress(quest: Pick<DailyQuest, "current" | "target" | "completed">): number {
  if (quest.completed) return 100;
  if (!Number.isFinite(quest.target) || quest.target <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((quest.current || 0) / quest.target) * 100)));
}

export function nextWorkoutQuest(quests: DailyQuest[]): DailyQuest | undefined {
  return quests.find(quest => !quest.completed && questProgress(quest) < 100 && questExerciseType(quest));
}
