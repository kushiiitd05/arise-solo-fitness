import { describe, expect, it } from "vitest";
import { availableMana, gameReducer, initialState } from "@/lib/gameReducer";

const hunter = {
  ...initialState,
  user: { ...initialState.user, level: 2 },
  stats: { ...initialState.stats, intelligence: 10, manaSpent: 0 },
};

describe("USE_MANA", () => {
  it("spends mana immutably in both stat views", () => {
    const next = gameReducer(hunter, { type: "USE_MANA", payload: 10 });
    expect(availableMana(hunter)).toBe(20);
    expect(availableMana(next)).toBe(10);
    expect(next.stats.manaSpent).toBe(10);
    expect(next.user.stats).toBe(next.stats);
    expect(next).not.toBe(hunter);
    expect(hunter.stats.manaSpent).toBe(0);
  });

  it.each([0, -5, 1.5, Number.NaN, Infinity, 21])("ignores invalid or unaffordable spend %s", payload => {
    expect(gameReducer(hunter, { type: "USE_MANA", payload })).toBe(hunter);
  });

  it("clears spent mana when state resets on sign out", () => {
    const spent = gameReducer(hunter, { type: "USE_MANA", payload: 10 });
    expect(gameReducer(spent, { type: "SET_DATA", payload: initialState }).stats.manaSpent).toBe(0);
  });
});

describe("chapter reading states", () => {
  const at = "2026-12-01T10:00:00.000Z";
  it("keeps earned, opened and read distinct", () => {
    expect(initialState.chapters[0]).toMatchObject({ unlocked: true });
    expect(initialState.chapters[0].openedAt).toBeUndefined();
    const opened = gameReducer(initialState, { type: "OPEN_CHAPTER", payload: { id: "1", at } });
    expect(opened.chapters[0].openedAt).toBe(at);
    expect(opened.chapters[0].readAt).toBeUndefined();
    const read = gameReducer(opened, { type: "MARK_CHAPTER_READ", payload: { id: "1", at } });
    expect(read.chapters[0].readAt).toBe(at);
    expect(initialState.chapters[0].openedAt).toBeUndefined();
  });

  it("cannot open a locked chapter or read an unopened one, and keeps the first timestamp", () => {
    expect(gameReducer(initialState, { type: "OPEN_CHAPTER", payload: { id: "2", at } })).toBe(initialState);
    expect(gameReducer(initialState, { type: "MARK_CHAPTER_READ", payload: { id: "1", at } })).toBe(initialState);
    const opened = gameReducer(initialState, { type: "OPEN_CHAPTER", payload: { id: "1", at } });
    expect(gameReducer(opened, { type: "OPEN_CHAPTER", payload: { id: "1", at: "2027-01-01T00:00:00.000Z" } })).toBe(opened);
  });
});
