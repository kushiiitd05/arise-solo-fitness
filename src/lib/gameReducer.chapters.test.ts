import { describe, expect, it } from "vitest";
import { availableMana, gameReducer, initialState, type GameState } from "@/lib/gameReducer";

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

describe("chapter unlocks from a cleared daily plan", () => {
  const plan = (current: number) => ["a", "b"].map(id => ({ id, name: id, icon: "", target: 1, current, xp: 10, completed: current >= 1, type: "PUSHUP" as const }));
  const clear = (state: GameState) => ["a", "b"].reduce<GameState>(
    (next, questId) => gameReducer(next, { type: "UPDATE_QUEST", payload: { questId, increment: 1 } }), { ...state, dailyQuests: plan(0) });
  const earned = (state: GameState) => state.chapters.filter(c => c.unlocked).length;

  it("unlocks the next chapter only when the whole plan is cleared", () => {
    const partial = gameReducer({ ...initialState, dailyQuests: plan(0) }, { type: "UPDATE_QUEST", payload: { questId: "a", increment: 1 } });
    expect(earned(partial)).toBe(1);
    const done = clear(initialState);
    expect(earned(done)).toBe(2);
    expect(done.chapters[1]).toMatchObject({ id: "2", unlocked: true });
    expect(done.chapters[1].openedAt).toBeUndefined();
  });

  it("never awards the same cleared plan twice", () => {
    const done = clear(initialState);
    expect(earned(gameReducer(done, { type: "UPDATE_QUEST", payload: { questId: "a", increment: 1 } }))).toBe(2);
  });

  it("goes past four and stops at two hundred", () => {
    let state = initialState;
    for (let day = 0; day < 6; day++) state = clear(state);
    expect(earned(state)).toBe(7);
    for (let day = 0; day < 200; day++) state = clear(state);
    expect(earned(state)).toBe(200);
    expect(state.chapters).toHaveLength(200);
  });
});
