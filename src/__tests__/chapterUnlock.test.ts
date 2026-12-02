import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/gameReducer";
import { createProgressionReceipt, snapshotProgression } from "@/lib/game/progressionReceipt";
import { unlockedChapters } from "@/lib/content/rewardProgress";

// CH-01: a server chapter count past the old cap of four is presented as a gain.
describe("chapters_unlocked past four", () => {
  it("reports one new chapter when the saved count moves from 4 to 5", () => {
    const state = { ...initialState, chapters: unlockedChapters(initialState.chapters, 4) };
    const before = snapshotProgression(state);
    const receipt = createProgressionReceipt(before, before, { id: "claim", workoutXp: 0, questXp: 0, chaptersUnlocked: 5 });
    expect(receipt.chaptersGained).toBe(1);
  });
});
