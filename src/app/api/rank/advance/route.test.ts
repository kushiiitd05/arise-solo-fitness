import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { rpc, getUserId } = vi.hoisted(() => ({ rpc: vi.fn(), getUserId: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { rpc } }));
import { POST } from "./route";
const request = (body: unknown) => new NextRequest("http://localhost/api/rank/advance", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => { vi.clearAllMocks(); getUserId.mockResolvedValue("verified-hunter"); rpc.mockResolvedValue({ data: { success: true, newRank: "D", xpBonus: 1000, statPoints: 5 }, error: null }); });
describe("rank trial transaction boundary", () => {
  it("requires authentication", async () => {
    getUserId.mockResolvedValue(null);
    expect((await POST(request({ expectedRank: "E", trialPassed: true }))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([{ trialPassed: true }, { expectedRank: "E", trialPassed: "true" }, { expectedRank: "MONARCH", trialPassed: true }])("rejects malformed trial %j", async body => {
    expect((await POST(request(body))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("binds a successful trial to its starting rank and verified identity", async () => {
    const response = await POST(request({ expectedRank: "E", trialPassed: true, userId: "victim", xpBonus: 1e9 }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("advance_hunter_rank", { p_user_id: "verified-hunter", p_expected_rank: "E", p_trial_passed: true });
  });
  it("records a failure through the same transaction", async () => {
    await POST(request({ expectedRank: "E", trialPassed: false }));
    expect(rpc).toHaveBeenCalledWith("advance_hunter_rank", { p_user_id: "verified-hunter", p_expected_rank: "E", p_trial_passed: false });
  });
  it("surfaces a gate/cooldown rejection as forbidden", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "Rank trial is on cooldown" } });
    expect((await POST(request({ expectedRank: "E", trialPassed: true }))).status).toBe(403);
  });
  it("returns the transaction's zero bonuses when an old trial is retried", async () => {
    rpc.mockResolvedValue({ data: { success: true, alreadyAdvanced: true, newRank: "D", xpBonus: 0, statPoints: 0 }, error: null });
    expect(await (await POST(request({ expectedRank: "E", trialPassed: true }))).json()).toEqual({ success: true, alreadyAdvanced: true, newRank: "D", xpBonus: 0, statPoints: 0 });
  });
});
