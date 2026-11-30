import { describe, it, expect } from "vitest";
import { gameReducer, initialState } from "@/lib/gameReducer";

describe("gameReducer progression", () => {
  it("keeps rank trial-gated when level and XP make the hunter eligible", () => {
    const state = { ...initialState, user: { ...initialState.user, level: 10, rank: "E", stats: { ...initialState.user.stats, totalXpEarned: 4_800 } } };
    const result = gameReducer(state, { type: "ADD_XP", payload: 200 });
    expect(result.user.rank).toBe("E");
    expect(result.user.stats.totalXpEarned).toBe(5_000);
  });
  it.each([NaN, Infinity, -1, "100", 1e12])("rejects invalid XP %s without corrupting state", payload => {
    expect(gameReducer(initialState, { type: "ADD_XP", payload: payload as number })).toBe(initialState);
  });
  it("hydrates both stats views from the persisted user", () => {
    const stats = { ...initialState.stats, strength: 42, availablePoints: 8 };
    const result = gameReducer(initialState, { type: "SET_USER", payload: { stats } });
    expect(result.stats).toEqual(stats);
    expect(result.user.stats).toBe(result.stats);
  });
  it("awards the displayed quest XP total in the local sandbox", () => {
    const state = { ...initialState, dailyQuests: [
      { ...initialState.dailyQuests[0], id: "one", target: 1, current: 1, completed: true, xp: 120 },
      { ...initialState.dailyQuests[1], id: "two", target: 1, current: 0, completed: false, xp: 120 },
    ] };
    const next = gameReducer(state, { type: "UPDATE_QUEST", payload: { questId: "two", increment: 1 } });
    expect(next.user.currentXp).toBe(240);
    expect(next.stats.totalXpEarned).toBe(240);
  });
  it("normalizes the one-time daily bonus through the XP engine", () => {
    const state = { ...initialState, user: { ...initialState.user, currentXp: 750, stats: { ...initialState.stats, totalXpEarned: 750 } }, dailyQuests: [{ ...initialState.dailyQuests[0], current: 59, target: 60, xp: 500 }] };
    const next = gameReducer(state, { type: "UPDATE_QUEST", payload: { questId: "dq1", increment: 1 } });
    expect(next.user.level).toBe(2);
    expect(next.user.currentXp).toBe(250);
    expect(next.stats.totalXpEarned).toBe(1250);
    expect(next.stats.availablePoints).toBe(3);
    const replay = gameReducer(next, { type: "UPDATE_QUEST", payload: { questId: "dq1", increment: 1 } });
    expect(replay.user.currentXp).toBe(250);
    const backwards = gameReducer(next, { type: "UPDATE_QUEST", payload: { questId: "dq1", increment: -100 } });
    expect(backwards).toBe(next);
  });
});
