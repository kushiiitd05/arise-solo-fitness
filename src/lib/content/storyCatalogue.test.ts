import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/gameReducer";
import { REWARD_CHAPTERS, STORY_CHAPTER_COUNT, rewardChapter } from "./storyCatalogue";

describe("story catalogue", () => {
  it("maps reward N to story chapter N for all 200 chapters", () => {
    expect(STORY_CHAPTER_COUNT).toBe(200);
    expect(REWARD_CHAPTERS.map(c => c.number)).toEqual(Array.from({ length: 200 }, (_, i) => i + 1));
    expect(REWARD_CHAPTERS.every(c => c.id === String(c.number))).toBe(true);
    expect(initialState.chapters.map(c => c.id)).toEqual(REWARD_CHAPTERS.map(c => c.id));
    expect(initialState.chapters.filter(c => c.unlocked).map(c => c.id)).toEqual(["1"]);
  });

  it("does not invent titles or notes for chapters without reward art", () => {
    expect(rewardChapter("4")).toMatchObject({ title: "Shadow Extraction" });
    expect(rewardChapter("150")).toEqual({ id: "150", number: 150, title: "Story chapter 150", art: null, note: null });
    expect(rewardChapter("0")).toBeNull();
    expect(rewardChapter("201")).toBeNull();
  });

  it("carries no reading address in the repository catalogue", () => {
    expect(JSON.stringify([REWARD_CHAPTERS, initialState.chapters])).not.toMatch(/https?:/);
  });
});
