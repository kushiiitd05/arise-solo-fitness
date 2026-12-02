import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { rpc, getUserId } = vi.hoisted(() => ({ rpc: vi.fn(), getUserId: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { rpc } }));
import { POST } from "./route";
const requestId = "00000000-0000-4000-8000-000000000001";
const request = (body: unknown) => new NextRequest("http://localhost/api/xp/award", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => { vi.clearAllMocks(); getUserId.mockResolvedValue("verified-hunter"); rpc.mockResolvedValue({ data: { success: true, xpAwarded: 105, newXp: 105, newLevel: 1 }, error: null }); });
describe("workout XP transaction boundary", () => {
  it("rejects an unauthenticated reward before reaching the database", async () => {
    getUserId.mockResolvedValue(null);
    expect((await POST(request({ exerciseId: "pushup", acceptedReps: 10, requestId }))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([
    { amount: 100, requestId },
    { exerciseId: "pushup", acceptedReps: 10 },
    { exerciseId: "cardio", acceptedReps: 10, requestId },
    { exerciseId: "pushup", acceptedReps: 201, requestId },
    { exerciseId: "pushup", acceptedReps: "10", requestId },
    { exerciseId: "plank", acceptedReps: 10, requestId },
  ])("rejects a reward request the server cannot compute: %o", async body => {
    expect((await POST(request(body))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("lets the server compute XP from accepted reps and ignores client XP, identity and rank", async () => {
    const response = await POST(request({ exerciseId: "pushup", acceptedReps: 10, requestId, activeSeconds: 40, amount: 100000, userId: "victim", hunter_rank: "S" }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("record_workout_session", { p_user_id: "verified-hunter", p_request_id: requestId, p_exercise_id: "pushup", p_units: 10, p_active_seconds: 40 });
  });
  it("records a timed hold in seconds", async () => {
    await POST(request({ exerciseId: "plank", durationSeconds: 45, requestId }));
    expect(rpc).toHaveBeenCalledWith("record_workout_session", expect.objectContaining({ p_exercise_id: "plank", p_units: 45, p_active_seconds: 0 }));
  });
  it("reports a conflicting retry as a client error", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "Reward request conflicts with an earlier claim" } });
    expect((await POST(request({ exerciseId: "pushup", acceptedReps: 10, requestId }))).status).toBe(400);
  });
  it("does not claim success when the transaction fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "private database detail" } });
    const response = await POST(request({ exerciseId: "pushup", acceptedReps: 10, requestId }));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not save workout reward" });
  });
});
