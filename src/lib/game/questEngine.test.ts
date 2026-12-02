import { describe, expect, it } from "vitest";
import { generateDynamicDailyQuests, QUEST_TARGET_CAPS } from "./questEngine";
import { TRACKABLE_QUEST_TYPES } from "./workoutCatalog";
import { questExerciseType } from "@/components/arise/missionProgress";

const CLASSES = ["NONE", "FIGHTER", "ASSASSIN", "TANK", "MAGE", "HEALER"];
const LEVELS = [1, 10, 50, 200, 1000];
const DATES = Array.from({ length: 60 }, (_, day) => new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10));
const HARD_HISTORY = [{ all_completed: true }, { all_completed: true }, { all_completed: true }];

function everyGeneratedQuest() {
  return CLASSES.flatMap(jobClass => LEVELS.flatMap(level => DATES.flatMap(date =>
    generateDynamicDailyQuests(level, jobClass, date, HARD_HISTORY))));
}

describe("daily quest generation", () => {
  it("only issues quests the workout screen can log, so every day can be cleared", () => {
    for (const quest of everyGeneratedQuest()) {
      expect(TRACKABLE_QUEST_TYPES).toContain(quest.type);
      expect(questExerciseType(quest)).toBe(quest.type);
    }
  });

  it("never issues an unmeasurable distance quest", () => {
    expect(everyGeneratedQuest().some(quest => quest.type === "CARDIO")).toBe(false);
  });

  it("caps every target per exercise type regardless of level, class or difficulty", () => {
    for (const quest of everyGeneratedQuest()) {
      const cap = QUEST_TARGET_CAPS[quest.type as keyof typeof QUEST_TARGET_CAPS];
      expect(cap).toBeGreaterThan(0);
      expect(quest.target).toBeGreaterThanOrEqual(1);
      expect(quest.target).toBeLessThanOrEqual(cap);
    }
  });

  it("keeps the timed plank hold short enough to be safe", () => {
    expect(QUEST_TARGET_CAPS.PLANK).toBeLessThanOrEqual(180);
  });

  it("still issues four distinct quests with positive rewards", () => {
    const quests = generateDynamicDailyQuests(5, "FIGHTER", "2026-12-02");
    expect(quests).toHaveLength(4);
    expect(new Set(quests.map(quest => quest.type)).size).toBe(4);
    expect(quests.every(quest => quest.xp_reward > 0 && quest.current === 0 && !quest.completed)).toBe(true);
  });
});
