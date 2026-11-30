import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { rpc, getUserId } = vi.hoisted(() => ({ rpc: vi.fn(), getUserId: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { rpc } }));
import { POST as update } from "@/app/api/quests/update/route";
import { POST as complete } from "@/app/api/quests/complete/route";
const request = (body: unknown) => new NextRequest("http://localhost/api/quests/update", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => { vi.clearAllMocks(); getUserId.mockResolvedValue("verified-hunter"); rpc.mockResolvedValue({ data: { success: true, xpEarned: 0 }, error: null }); });
describe("quest progress transaction boundary", () => {
  it("rejects unauthenticated requests before reading or mutating progress", async () => {
    getUserId.mockResolvedValue(null);
    expect((await update(request({ questId: "dq1", newCurrent: 10 }))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([-1, "50", null, 1e8])("rejects invalid progress %s", async newCurrent => {
    expect((await update(request({ questId: "dq1", newCurrent }))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("uses verified identity rather than supplied userId, reward or target", async () => {
    await update(request({ userId: "someone-else", questId: "dq1", newCurrent: 10, xp: 999999, target: 1 }));
    expect(rpc).toHaveBeenCalledWith("record_quest_progress", { p_user_id: "verified-hunter", p_quest_id: "dq1", p_current: 10, p_complete: false });
  });
  it("completion confirms persisted progress without fabricating reps", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "Quest target has not been reached" } });
    expect((await complete(request({ questId: "dq1", newCurrent: 999 }))).status).toBe(400);
    expect(rpc).toHaveBeenCalledWith("record_quest_progress", expect.objectContaining({ p_current: null, p_complete: true }));
  });
  it("returns the transaction's zero reward on a replay", async () => {
    const response = await complete(request({ questId: "dq1" }));
    expect(await response.json()).toEqual({ success: true, xpEarned: 0 });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
