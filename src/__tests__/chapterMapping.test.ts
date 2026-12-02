import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/gameReducer";
import { unlockedChapters } from "@/lib/content/rewardProgress";

// CH-03: Session init mapping — chapters_unlocked (count) -> chapters[] (unlocked flags)
describe("chapters_unlocked DB value -> GameState.chapters mapping", () => {
  it.each([1, 3, 5, 200])("unlocks chapters 1 to %s and nothing after", count => {
    const mapped = unlockedChapters(initialState.chapters, count);
    expect(mapped.filter(c => c.unlocked).map(c => c.id)).toEqual(Array.from({ length: count }, (_, i) => String(i + 1)));
  });
});
