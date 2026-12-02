import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { from, rpc, getUserId } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), getUserId: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { from, rpc } }));
import { POST } from "./route";

const hunterAt = (level: number) => from.mockReturnValue({
  select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn().mockResolvedValue({ data: { level }, error: null }),
});
const request = () => new NextRequest("http://localhost/api/boss/spawn", { method: "POST" });

beforeEach(() => {
  vi.clearAllMocks();
  getUserId.mockResolvedValue("verified-hunter");
  hunterAt(12);
  rpc.mockResolvedValue({ data: { id: "boss-1" }, error: null });
});

describe("POST /api/boss/spawn", () => {
  it("refuses hunters below raid level", async () => {
    hunterAt(9);
    expect((await POST(request())).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("opens today's shared raid from an eligible template", async () => {
    const response = await POST(request());
    expect(await response.json()).toEqual({ boss: { id: "boss-1" } });
    expect(rpc).toHaveBeenCalledWith("spawn_world_boss", expect.objectContaining({ p_template_id: "kasaka-venom-fang", p_xp_reward: 1000 }));
  });

  it("reports a resting day without an error", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ boss: null });
  });
});
