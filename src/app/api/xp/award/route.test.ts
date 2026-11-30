import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { rpc, getUserId } = vi.hoisted(() => ({ rpc: vi.fn(), getUserId: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { rpc } }));
import { POST } from "./route";
const requestId = "00000000-0000-4000-8000-000000000001";
const request = (body: unknown) => new NextRequest("http://localhost/api/xp/award", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => { vi.clearAllMocks(); getUserId.mockResolvedValue("verified-hunter"); rpc.mockResolvedValue({ data: { success: true, newXp: 100, newLevel: 1 }, error: null }); });
describe("workout XP transaction boundary", () => {
  it("rejects an unauthenticated reward before reaching the database", async () => {
    getUserId.mockResolvedValue(null);
    expect((await POST(request({ amount: 100, requestId }))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([0, -10, 1.5, "100", 100001])("rejects invalid reward %s", async amount => {
    expect((await POST(request({ amount, requestId }))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("requires a stable workout request ID to protect retries from double awards", async () => {
    expect((await POST(request({ amount: 100 }))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("uses the verified user ID and passes a single atomic award to the database", async () => {
    const response = await POST(request({ amount: 100, requestId, userId: "victim", hunter_rank: "S" }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("award_workout_xp", { p_user_id: "verified-hunter", p_amount: 100, p_request_id: requestId });
  });
  it("does not claim success when the transaction fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "private database detail" } });
    const response = await POST(request({ amount: 100, requestId }));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not save workout reward" });
  });
});
