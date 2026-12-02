import { describe, expect, it } from "vitest";
import { ENEMY_ROSTER, SECONDS_PER_HIT, deriveEncounter, encounterAnnouncement, enemyForExercise, type EncounterStageName } from "./encounter";
import { WORKOUT_EXERCISES } from "./workoutCatalog";

const reps = (units: number, target = 10) => deriveEncounter({ exerciseId: "pushup", unit: "REPS", units, target });
const hold = (units: number, target = 30) => deriveEncounter({ exerciseId: "plank", unit: "SECONDS", units, target });
const ORDER: readonly EncounterStageName[] = ["engaged", "staggered", "finisher", "defeated"];

describe("automatic encounter", () => {
  it("does no damage without accepted work", () => {
    const state = reps(0);
    expect(state).toMatchObject({ damage: 0, hits: 0, stage: "engaged", milestones: [] });
    expect(state.hp).toBe(state.maxHp);
    expect(state.maxHp).toBeGreaterThan(0);
  });

  it("lowers HP with every accepted rep and defeats the enemy exactly at the prescribed target", () => {
    for (let units = 1; units <= 10; units++) expect(reps(units).hp).toBeLessThan(reps(units - 1).hp);
    expect(reps(9).hp).toBeGreaterThan(0);
    expect(reps(9).stage).not.toBe("defeated");
    expect(reps(10)).toMatchObject({ hp: 0, stage: "defeated", hits: 10 });
    expect(reps(10).damage).toBe(reps(10).maxHp);
  });

  it("walks through staggered and finisher stages", () => {
    expect(reps(4).stage).toBe("engaged");
    expect(reps(5)).toMatchObject({ stage: "staggered", milestones: ["staggered"] });
    expect(reps(8)).toMatchObject({ stage: "finisher", milestones: ["staggered", "finisher"] });
    expect(reps(10).milestones).toEqual(["staggered", "finisher", "defeated"]);
  });

  it("opens the finisher when one unit remains on a short set, but never before work is logged", () => {
    expect(reps(0, 1).stage).toBe("engaged");
    expect(reps(1, 1).stage).toBe("defeated");
    expect(reps(1, 2).stage).toBe("finisher");
  });

  it.each([1, 2, 3, 7, 10, 63, 200])("is monotonic across a whole set of %i, so nothing ever heals", target => {
    let previous = reps(0, target);
    for (let units = 1; units <= target + 3; units++) {
      const next = reps(units, target);
      expect(next.hp).toBeLessThanOrEqual(previous.hp);
      expect(next.hits).toBeGreaterThanOrEqual(previous.hits);
      expect(ORDER.indexOf(next.stage)).toBeGreaterThanOrEqual(ORDER.indexOf(previous.stage));
      expect(next.milestones.length).toBeGreaterThanOrEqual(previous.milestones.length);
      previous = next;
    }
  });

  it("ignores time and repeated reads: the same accepted work is the same encounter", () => {
    expect(reps(6)).toEqual(reps(6));
  });

  it("clips work beyond the target instead of asking for more", () => {
    expect(reps(500)).toEqual(reps(10));
  });

  it.each([NaN, -4, Infinity, -Infinity])("treats invalid accepted work %s as none", units => {
    expect(reps(units)).toMatchObject({ units: 0, damage: 0, stage: "engaged" });
  });

  it.each([0, -1, NaN])("keeps a playable encounter for an invalid target %s", target => {
    expect(reps(0, target)).toMatchObject({ target: 1, stage: "engaged" });
  });

  it("moves HP every held second while strikes land on a calmer cadence", () => {
    expect(hold(1).hp).toBeLessThan(hold(0).hp);
    expect(hold(SECONDS_PER_HIT - 1).hits).toBe(0);
    expect(hold(SECONDS_PER_HIT).hits).toBe(1);
    expect(hold(32, 32).stage).toBe("defeated");
    expect(hold(32, 32).hits).toBe(Math.ceil(32 / SECONDS_PER_HIT));
    expect(hold(3, 3)).toMatchObject({ hits: 1, hp: 0 });
  });

  it("never mutates or shares writable results", () => {
    expect(Object.isFrozen(reps(5))).toBe(true);
    expect(Object.isFrozen(reps(5).milestones)).toBe(true);
    expect(Object.isFrozen(ENEMY_ROSTER)).toBe(true);
  });
});

describe("enemy roster", () => {
  it("is small, uniquely named and covers every catalogued exercise", () => {
    expect(ENEMY_ROSTER.length).toBeGreaterThanOrEqual(3);
    expect(ENEMY_ROSTER.length).toBeLessThanOrEqual(6);
    expect(new Set(ENEMY_ROSTER.map(enemy => enemy.name)).size).toBe(ENEMY_ROSTER.length);
    for (const id of Object.keys(WORKOUT_EXERCISES)) expect(ENEMY_ROSTER).toContain(enemyForExercise(id));
  });

  it("chooses the same enemy for the same exercise, including unlisted ones", () => {
    expect(enemyForExercise("pushup")).toBe(enemyForExercise("diamond_pushup"));
    expect(enemyForExercise("squat")).not.toBe(enemyForExercise("pushup"));
    expect(enemyForExercise("ai-mission-77")).toBe(enemyForExercise("ai-mission-77"));
    expect(ENEMY_ROSTER).toContain(enemyForExercise("constructor"));
    expect(ENEMY_ROSTER).toContain(enemyForExercise(""));
  });
});

describe("milestone announcements", () => {
  it("says nothing while merely engaged and names only the latest milestone", () => {
    expect(encounterAnnouncement(reps(2))).toBe("");
    expect(encounterAnnouncement(reps(5))).toMatch(/staggered/i);
    expect(encounterAnnouncement(reps(6))).toBe(encounterAnnouncement(reps(5)));
    expect(encounterAnnouncement(reps(8))).toMatch(/finisher/i);
    expect(encounterAnnouncement(reps(1, 1))).toMatch(/defeated/i);
  });
});
