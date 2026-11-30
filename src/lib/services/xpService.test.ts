import { beforeEach, describe, expect, it, vi } from "vitest";
const { fetchReward, getAuthHeaders } = vi.hoisted(() => ({ fetchReward: vi.fn(), getAuthHeaders: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/lib/api-client", () => ({ getAuthHeaders }));
import { awardXp } from "./xpService";
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal("fetch", fetchReward);
  getAuthHeaders.mockResolvedValue({ Authorization: "Bearer signed-token", "Content-Type": "application/json" });
  fetchReward.mockResolvedValue({ ok: true, json: async () => ({ levelsGained: 1, newLevel: 10, prevLevel: 9, newRank: "E", prevRank: "E", statPointsAwarded: 3, newXp: 10 }) });
});
describe("workout reward client", () => {
  it("sends a retry identity and access token, preserving rank until a trial succeeds", async () => {
    const result = await awardXp("hunter", 300, "00000000-0000-4000-8000-000000000001");
    expect(fetchReward).toHaveBeenCalledExactlyOnceWith("/api/xp/award", { method: "POST", headers: { Authorization: "Bearer signed-token", "Content-Type": "application/json" }, body: JSON.stringify({ amount: 300, requestId: "00000000-0000-4000-8000-000000000001" }) });
    expect(result?.newLevel).toBe(10);
    expect(result?.newRank).toBe("E");
    expect(result?.rankPromoted).toBe(false);
  });
  it("does not contact cloud services for the isolated training sandbox", async () => {
    expect(await awardXp("local-user", 300)).toBeNull();
    expect(fetchReward).not.toHaveBeenCalled();
  });
  it("reports failure when the transaction fails instead of faking a saved reward", async () => {
    fetchReward.mockResolvedValue({ ok: false });
    expect(await awardXp("hunter", 300)).toBeNull();
  });
});
