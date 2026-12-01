import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/gameReducer";
import { createTrainingState } from "@/lib/demo/trainingState";
import { nextTrainingArc, trainingArcs } from "./codexMilestones";

describe("training story milestones", () => {
  it("does not promote a high-level hunter's story rank without a saved trial rank", () => {
    const state = createTrainingState();
    state.user.level = 100;
    state.stats.totalXpEarned = 1_000_000;
    expect(trainingArcs(state).find(arc => arc.id === "license-trial")?.complete).toBe(false);
    state.user.rank = "D";
    expect(trainingArcs(state).find(arc => arc.id === "license-trial")?.complete).toBe(true);
  });
  it("uses the best streak so today's reset does not erase a completed story milestone", () => {
    const state = createTrainingState();
    state.stats.currentStreak = 0;
    state.stats.longestStreak = 7;
    expect(trainingArcs(state).find(arc => arc.id === "seven-day-watch")?.complete).toBe(true);
  });
  it("requires both the S-rank license and100workouts for the final arc", () => {
    const state = createTrainingState();
    state.user.rank = "S";
    state.stats.totalWorkouts = 50;
    expect(trainingArcs(state).find(arc => arc.id === "hunter-legacy")).toMatchObject({progress:75,complete:false});
    state.stats.totalWorkouts = 100;
    expect(trainingArcs(state).find(arc => arc.id === "hunter-legacy")?.complete).toBe(true);
  });
  it("derives bounded progress and identifies the next objective without changing saved state", () => {
    const state = structuredClone(initialState);
    state.stats.totalWorkouts = Number.NaN;
    const arcs = trainingArcs(state);
    expect(arcs).toHaveLength(8);
    expect(arcs.every(arc => Number.isFinite(arc.progress) && arc.progress >= 0 && arc.progress <= 100)).toBe(true);
    expect(nextTrainingArc(arcs)?.id).toBe("first-contract");
    expect(state.user.level).toBe(1);
    expect(state.stats.totalXpEarned).toBe(0);
  });
});
