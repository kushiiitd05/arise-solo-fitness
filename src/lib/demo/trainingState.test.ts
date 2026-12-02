import { describe, expect, it } from "vitest";
import { createTrainingState, readTrainingState } from "./trainingState";

describe("saved training sandbox", () => {
  it("extends a four-chapter save to the full log without losing earned or read marks", () => {
    const old = createTrainingState();
    const saved = { ...old, chapters: [
      { id: "1", title: "The Awakening", unlocked: true, openedAt: "a", readAt: "b" },
      { id: "2", title: "The Double Dungeon", unlocked: true, openedAt: "c" },
      { id: "3", title: "Rebirth", unlocked: false }, { id: "4", title: "Shadow Extraction", unlocked: false },
    ] };
    const restored = readTrainingState(JSON.stringify(saved));
    expect(restored.chapters).toHaveLength(200);
    expect(restored.chapters.filter(c => c.unlocked)).toHaveLength(2);
    expect(restored.chapters[0]).toMatchObject({ openedAt: "a", readAt: "b" });
    expect(restored.chapters[1].openedAt).toBe("c");
    expect(restored.chapters[1].readAt).toBeUndefined();
  });

  it("ignores a damaged chapter list", () => {
    const saved = { ...createTrainingState(), chapters: [null, 7, { id: "999", unlocked: true }] };
    const restored = readTrainingState(JSON.stringify(saved));
    expect(restored.chapters).toHaveLength(200);
    expect(restored.chapters.filter(c => c.unlocked)).toHaveLength(1);
    expect(readTrainingState(JSON.stringify({ ...saved, chapters: "x" })).chapters).toHaveLength(200);
  });
});
