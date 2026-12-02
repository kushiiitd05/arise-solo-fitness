import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { rpc, getUserId } = vi.hoisted(() => ({ rpc: vi.fn(), getUserId: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { rpc } }));
import { POST as update } from "@/app/api/quests/update/route";
import { POST as complete } from "@/app/api/quests/complete/route";
import { POST as penalty } from "@/app/api/quests/penalty/route";
const request = (body: unknown) => new NextRequest("http://localhost/api/quests/update", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => { vi.clearAllMocks(); getUserId.mockResolvedValue("verified-hunter"); rpc.mockResolvedValue({ data: { success: true, xpEarned: 0 }, error: null }); });
describe("retired quest write endpoints", () => {
  it("no longer accepts client-claimed progress; reps arrive only through saved workouts", async () => {
    const response = await update();
    expect(response.status).toBe(410);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("no longer settles quests on request; saved workouts settle the day", async () => {
    const response = await complete();
    expect(response.status).toBe(410);
    expect(await response.json()).toEqual({ error: expect.stringContaining("/api/xp/award") });
    expect(getUserId).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("missed-day penalty boundary", () => {
  it("requires a verified hunter", async () => {
    getUserId.mockResolvedValue(null);
    expect((await penalty(request({}))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("is decided by the server transaction for the verified hunter only", async () => {
    rpc.mockResolvedValue({ data: { penalty: true, missedDate: "2026-12-01", currentStreak: 0 }, error: null });
    const response = await penalty(request({ userId: "victim", penalty: false }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ penalty: true, missedDate: "2026-12-01", currentStreak: 0 });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("check_daily_penalty", { p_user_id: "verified-hunter" });
  });
  it("hides database details when the check fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "private detail" } });
    const response = await penalty(request({}));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not check daily quests" });
  });
});
