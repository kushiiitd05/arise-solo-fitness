import { describe, expect, it } from "vitest";
import { TRIAL_REP_CAPS, buildTrialPlan } from "./RankTrialEngine.plan";

describe("rank trial plan", () => {
  it("never requires cardio the app cannot log", () => {
    expect(buildTrialPlan(10, "FIGHTER").map(step => step.type)).toEqual(["PUSHUP", "SQUAT", "SITUP"]);
  });
  it.each(["FIGHTER", "TANK", "ASSASSIN", "MAGE", "HEALER", "NONE", "UNKNOWN"])("caps targets for a very high level %s", jobClass => {
    for (const step of buildTrialPlan(200, jobClass)) {
      expect(step.target).toBeLessThanOrEqual(TRIAL_REP_CAPS[step.type]);
      expect(Number.isInteger(step.target)).toBe(true);
    }
  });
  it("asks twice the daily target below the cap", () => {
    expect(buildTrialPlan(10, "NONE").map(step => step.target)).toEqual([40, 40, 40]);
  });
});
