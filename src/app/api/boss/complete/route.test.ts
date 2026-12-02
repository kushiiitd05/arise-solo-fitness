import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { rpc, getUserId } = vi.hoisted(() => ({ rpc: vi.fn(), getUserId: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { rpc } }));
import { POST } from "./route";
const BOSS = "3f2b6c1a-9d4e-4f7a-8b2c-1e5d6a7b8c9d";
const request = (body: unknown) => new NextRequest("http://localhost/api/boss/complete", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => { vi.clearAllMocks(); getUserId.mockResolvedValue("verified-hunter"); rpc.mockResolvedValue({ data: { success: true }, error: null }); });

describe("boss reward claim boundary", () => {
  it("requires a verified hunter", async () => {
    getUserId.mockResolvedValue(null);
    expect((await POST(request({ bossId: BOSS }))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([undefined, null, 7, "", "boss", `00000000-${"-".repeat(27)}`, "00000000-0000000000000000000000000000", `${BOSS}0`, ` ${BOSS}`])(
    "rejects malformed boss ID %j with 400", async bossId => {
      expect((await POST(request({ bossId }))).status).toBe(400);
      expect(rpc).not.toHaveBeenCalled();
    });
  it("claims for the verified hunter with a well-formed ID", async () => {
    expect((await POST(request({ bossId: BOSS.toUpperCase() }))).status).toBe(200);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("claim_boss_reward", { p_user_id: "verified-hunter", p_boss_id: BOSS.toUpperCase() });
  });
});
