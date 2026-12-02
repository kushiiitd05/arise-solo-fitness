import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/gameReducer";
import { applyReadingLog, loadReadingLog, saveReadingLog } from "./readingLog";

function memoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const data = new Map<string, string>();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); } };
}
const opened = "2026-12-01T10:00:00.000Z";
const read = "2026-12-01T11:00:00.000Z";

describe("device reading log", () => {
  it("restores opened and read marks after chapters are rebuilt from the server", () => {
    const storage = memoryStorage();
    const marked = initialState.chapters.map(c => c.id === "1" ? { ...c, openedAt: opened, readAt: read } : c);
    saveReadingLog(storage, "hunter-a", marked);
    const restored = applyReadingLog(initialState.chapters, loadReadingLog(storage, "hunter-a"));
    expect(restored[0]).toMatchObject({ openedAt: opened, readAt: read });
    expect(restored[1].openedAt).toBeUndefined();
    expect(loadReadingLog(storage, "hunter-b")).toEqual({});
  });

  it("never erases earlier marks when saving unmarked chapters", () => {
    const storage = memoryStorage();
    saveReadingLog(storage, "a", [{ ...initialState.chapters[0], openedAt: opened }]);
    saveReadingLog(storage, "a", initialState.chapters);
    expect(loadReadingLog(storage, "a")["1"]).toEqual({ openedAt: opened });
  });

  it("does not mutate the chapters and never marks a chapter as earned", () => {
    const input = initialState.chapters;
    const result = applyReadingLog(input, { "2": { openedAt: opened } });
    expect(input[1].openedAt).toBeUndefined();
    expect(result[1].unlocked).toBe(false);
  });

  it("survives corrupt or unavailable storage", () => {
    expect(loadReadingLog({ getItem: () => "{oops" }, "a")).toEqual({});
    expect(loadReadingLog({ getItem: () => { throw new Error("blocked"); } }, "a")).toEqual({});
    expect(loadReadingLog({ getItem: () => JSON.stringify({ "1": { openedAt: 5 }, "2": null }) }, "a")).toEqual({});
    expect(() => saveReadingLog({ getItem: () => null, setItem: () => { throw new Error("full"); } }, "a", initialState.chapters)).not.toThrow();
  });
});
