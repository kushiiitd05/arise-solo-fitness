import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { from, getUserId, eq } = vi.hoisted(() => ({ from: vi.fn(), getUserId: vi.fn(), eq: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { from } }));
import { POST } from "./route";
const ITEM = "3f2b6c1a-9d4e-4f7a-8b2c-1e5d6a7b8c9d";
const request = (body: unknown) => new NextRequest("http://localhost/api/inventory/equip", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => {
  vi.clearAllMocks(); getUserId.mockResolvedValue("verified-hunter");
  const query = { update: vi.fn().mockReturnThis(), eq, select: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: { id: ITEM }, error: null }) };
  eq.mockReturnValue(query); from.mockReturnValue(query);
});

describe("equip boundary", () => {
  it("requires a verified hunter", async () => {
    getUserId.mockResolvedValue(null);
    expect((await POST(request({ userItemId: ITEM, equip: true }))).status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });
  it.each([undefined, null, 7, true, [ITEM], { id: ITEM }, "", "item-1", "-".repeat(36), `${ITEM}0`])(
    "rejects malformed item ID %j with 400", async userItemId => {
      expect((await POST(request({ userItemId, equip: true }))).status).toBe(400);
      expect(from).not.toHaveBeenCalled();
    });
  it("rejects a non-boolean equip flag", async () => {
    expect((await POST(request({ userItemId: ITEM, equip: "yes" }))).status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });
  it("updates only the verified hunter's row", async () => {
    expect((await POST(request({ userItemId: ITEM, equip: false }))).status).toBe(200);
    expect(eq).toHaveBeenCalledWith("id", ITEM);
    expect(eq).toHaveBeenCalledWith("user_id", "verified-hunter");
  });
});
