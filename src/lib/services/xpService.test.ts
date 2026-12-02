import { beforeEach, describe, expect, it, vi } from "vitest";
const { fetchReward, getAuthHeaders, from } = vi.hoisted(() => ({ fetchReward: vi.fn(), getAuthHeaders: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { from } }));
vi.mock("@/lib/api-client", () => ({ getAuthHeaders }));
import * as xpService from "./xpService";
const { saveWorkoutSession } = xpService;
const requestId = "00000000-0000-4000-8000-000000000001";
const headers = { Authorization: "Bearer signed-token", "Content-Type": "application/json" };
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal("fetch", fetchReward);
  getAuthHeaders.mockResolvedValue(headers);
  fetchReward.mockResolvedValue({ ok: true, json: async () => ({ xpAwarded: 105, unitsAccepted: 10, questXp: 0, quests: [], levelsGained: 0, newLevel: 1, prevLevel: 1, newRank: "E", prevRank: "E", statPointsAwarded: 0, newXp: 105 }) });
});
describe("workout session client", () => {
  it("sends accepted reps and a retry identity, never an XP amount", async () => {
    const result = await saveWorkoutSession("hunter", { exerciseId: "pushup", unit: "REPS", units: 10, requestId, activeSeconds: 40 });
    expect(fetchReward).toHaveBeenCalledExactlyOnceWith("/api/xp/award", { method: "POST", headers, body: JSON.stringify({ exerciseId: "pushup", acceptedReps: 10, requestId, activeSeconds: 40 }) });
    expect(result?.xpAwarded).toBe(105);
    expect(result?.newRank).toBe("E");
  });
  it("sends a timed hold as seconds", async () => {
    await saveWorkoutSession("hunter", { exerciseId: "plank", unit: "SECONDS", units: 45, requestId, activeSeconds: 45 });
    expect(JSON.parse(fetchReward.mock.calls[0][1].body)).toEqual({ exerciseId: "plank", durationSeconds: 45, requestId, activeSeconds: 45 });
  });
  it("does not contact cloud services for the isolated training sandbox", async () => {
    expect(await saveWorkoutSession("local-user", { exerciseId: "pushup", unit: "REPS", units: 10, requestId, activeSeconds: 0 })).toBeNull();
    expect(fetchReward).not.toHaveBeenCalled();
  });
  it("reports failure when the transaction fails instead of faking a saved reward", async () => {
    fetchReward.mockResolvedValue({ ok: false });
    expect(await saveWorkoutSession("hunter", { exerciseId: "pushup", unit: "REPS", units: 10, requestId, activeSeconds: 0 })).toBeNull();
  });
  it("no longer exposes client-decided XP or browser-written workout history", () => {
    expect("awardXp" in xpService).toBe(false);
    expect("logWorkout" in xpService).toBe(false);
    expect(from).not.toHaveBeenCalled();
  });
});
