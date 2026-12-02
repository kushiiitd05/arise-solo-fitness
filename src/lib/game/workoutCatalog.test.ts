import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  WORKOUT_EXERCISES, DAILY_UNIT_CAPS, getWorkoutExercise, parseWorkoutClaim, previewWorkoutXp,
} from "./workoutCatalog";

const requestId = "00000000-0000-4000-8000-000000000001";

describe("server workout allowlist", () => {
  it("knows every standard and recommended mission id", () => {
    for (const id of ["pushup", "diamond_pushup", "wide_pushup", "squat", "jump_squat", "situp", "burpee", "lunge", "plank"]) {
      expect(getWorkoutExercise(id)).not.toBeNull();
    }
    expect(getWorkoutExercise("cardio")).toBeNull();
    expect(getWorkoutExercise("__proto__")).toBeNull();
  });

  it("matches the SQL allowlist seeded for the reward transaction", () => {
    const dir = path.resolve(__dirname, "../../../supabase/migrations");
    const sql = readdirSync(dir).filter(name => name.endsWith(".sql")).map(name => readFileSync(path.join(dir, name), "utf8")).join("\n");
    for (const spec of Object.values(WORKOUT_EXERCISES)) {
      expect(sql).toContain(`('${spec.id}', '${spec.questType}', '${spec.unit}', ${spec.xpPerUnit}, ${spec.maxUnitsPerSession})`);
    }
    expect(sql).toContain(`reps_cap integer := ${DAILY_UNIT_CAPS.REPS}`);
    expect(sql).toContain(`seconds_cap integer := ${DAILY_UNIT_CAPS.SECONDS}`);
  });
});

describe("workout XP preview", () => {
  it("uses accepted work, saved level and saved rank only", () => {
    const pushup = getWorkoutExercise("pushup")!;
    expect(previewWorkoutXp(pushup, 20, 1, "E")).toBe(210);
    expect(previewWorkoutXp(pushup, 0, 30, "S")).toBe(0);
    expect(previewWorkoutXp(pushup, 3, 2, "D")).toBe(36);
  });
});

describe("workout claim parsing", () => {
  it("accepts reps for rep exercises and seconds for timed holds", () => {
    expect(parseWorkoutClaim({ exerciseId: "pushup", acceptedReps: 12, requestId })).toEqual({ exerciseId: "pushup", units: 12, requestId, activeSeconds: 0 });
    expect(parseWorkoutClaim({ exerciseId: "plank", durationSeconds: 45, requestId, activeSeconds: 50 })).toEqual({ exerciseId: "plank", units: 45, requestId, activeSeconds: 50 });
  });

  it.each([
    { amount: 100000, requestId },
    { exerciseId: "pushup", acceptedReps: 12 },
    { exerciseId: "pushup", acceptedReps: 12, requestId: "not-a-uuid" },
    { exerciseId: "cardio", acceptedReps: 12, requestId },
    { exerciseId: "pushup", acceptedReps: 0, requestId },
    { exerciseId: "pushup", acceptedReps: 1.5, requestId },
    { exerciseId: "pushup", acceptedReps: 201, requestId },
    { exerciseId: "pushup", durationSeconds: 30, requestId },
    { exerciseId: "plank", acceptedReps: 30, requestId },
    { exerciseId: "plank", durationSeconds: 601, requestId },
    { exerciseId: "pushup", acceptedReps: 10, requestId, activeSeconds: -1 },
    null,
  ])("rejects %o", body => {
    expect(parseWorkoutClaim(body)).toBeNull();
  });
});
