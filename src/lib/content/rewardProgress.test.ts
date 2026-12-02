import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/gameReducer";
import {
  RANGE_SIZE, chapterRanges, earnedCount, latestEarnedNumber, nextUnlockHint, rangeIndexOf, unlockedChapters,
} from "./rewardProgress";

const chapters = initialState.chapters;

describe("reward progress", () => {
  it("unlocks exactly the first N chapters, past the old cap of four", () => {
    const result = unlockedChapters(chapters, 57);
    expect(earnedCount(result)).toBe(57);
    expect(result[56].unlocked).toBe(true);
    expect(result[57].unlocked).toBe(false);
    expect(earnedCount(chapters)).toBe(1);
  });

  it.each([[200, 200], [999, 200], [-3, 0], [Number.NaN, 0], [2.9, 2]])("bounds a saved count of %s to %s", (count, expected) => {
    expect(earnedCount(unlockedChapters(chapters, count))).toBe(expected);
  });

  it("keeps opened and read marks when the count is applied", () => {
    const marked = chapters.map(c => c.id === "1" ? { ...c, openedAt: "a", readAt: "b" } : c);
    expect(unlockedChapters(marked, 9)[0]).toMatchObject({ openedAt: "a", readAt: "b" });
    expect(unlockedChapters(marked, 9)[8].openedAt).toBeUndefined();
  });

  it("groups 200 chapters into ten ranges of twenty", () => {
    const ranges = chapterRanges(200);
    expect(RANGE_SIZE).toBe(20);
    expect(ranges).toHaveLength(10);
    expect(ranges[0]).toEqual({ first: 1, last: 20 });
    expect(ranges[9]).toEqual({ first: 181, last: 200 });
    expect([rangeIndexOf(0), rangeIndexOf(1), rangeIndexOf(20), rangeIndexOf(21), rangeIndexOf(200), rangeIndexOf(500)])
      .toEqual([0, 0, 0, 1, 9, 9]);
  });

  it("finds the latest earned chapter", () => {
    expect(latestEarnedNumber(unlockedChapters(chapters, 43))).toBe(43);
    expect(latestEarnedNumber(unlockedChapters(chapters, 0))).toBe(0);
  });

  it("hints at the next unlock without asking for unplanned exercise", () => {
    expect(nextUnlockHint(4, false)).toMatch(/next: chapter 5\. clear today's daily plan/i);
    expect(nextUnlockHint(4, true)).toMatch(/today's plan is cleared.*chapter 5.*next daily plan/i);
    expect(nextUnlockHint(200, false)).toMatch(/all 200 chapters earned/i);
    for (const hint of [nextUnlockHint(4, false), nextUnlockHint(4, true)]) expect(hint).not.toMatch(/extra|more reps/i);
  });
});
