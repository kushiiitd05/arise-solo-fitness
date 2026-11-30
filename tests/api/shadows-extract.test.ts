import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { from, getUserId } = vi.hoisted(() => ({ from: vi.fn(), getUserId: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { from } }));
import { POST } from "@/app/api/shadows/extract/route";
import { SHADOWS_DB } from "@/lib/game/shadowSystem";
const request = () => new NextRequest("http://localhost/api/shadows/extract", { method: "POST" });
function query(result: unknown) {
  const chain = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue(result), then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve) };
  return chain;
}
beforeEach(() => { vi.clearAllMocks(); getUserId.mockResolvedValue("verified-hunter"); });
describe("POST /api/shadows/extract", () => {
  it("requires verified identity", async () => {
    getUserId.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });
  it("does not consume tokens or query the catalogue when no tokens remain", async () => {
    const user = query({ data: { extraction_tokens: 0, hunter_rank: "E" }, error: null });
    from.mockReturnValue(user);
    const response = await POST(request());
    expect(response.status).toBe(400);
    expect(user.update).not.toHaveBeenCalled();
  });
  it("recognizes a complete army using the actual multi-row owned-shadow query", async () => {
    const user = query({ data: { extraction_tokens: 1, hunter_rank: "E" }, error: null });
    const owned = query({ data: SHADOWS_DB.map(shadow => ({ shadow_id: shadow.id })), error: null });
    from.mockImplementation(table => table === "users" ? user : owned);
    const response = await POST(request());
    expect(await response.json()).toEqual({ complete: true, extraction_tokens: 0 });
    expect(user.update).toHaveBeenCalledWith({ extraction_tokens: 0 });
  });
});
