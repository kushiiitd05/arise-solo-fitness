import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { rpc, from, getUserId } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), getUserId: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { rpc, from } }));
import { POST } from "./route";

const requestId = "00000000-0000-4000-8000-0000000000aa";
const request = (body: unknown) => new NextRequest("http://localhost/api/shadows/extract", { method: "POST", body: JSON.stringify(body) });

beforeEach(() => {
  vi.clearAllMocks();
  getUserId.mockResolvedValue("verified-hunter");
  rpc.mockResolvedValue({ data: { success: true, complete: false, extraction_tokens: 0, shadow: { id: "s1", name: "Igris", rank: "S", image: "x" }, alreadyProcessed: false }, error: null });
});

describe("POST /api/shadows/extract", () => {
  it("rejects a visitor before touching the database", async () => {
    getUserId.mockResolvedValue(null);
    expect((await POST(request({ requestId }))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([{}, { requestId: "not-a-uuid" }, { requestId: 42 }])("requires a request ID for idempotency: %o", async body => {
    expect((await POST(request(body))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("runs the whole extraction in one database transaction", async () => {
    const response = await POST(request({ requestId: requestId.toUpperCase(), shadowId: "chosen-by-client" }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("extract_shadow", { p_user_id: "verified-hunter", p_request_id: requestId });
    expect(from).not.toHaveBeenCalled();
    expect((await response.json()).shadow.name).toBe("Igris");
  });

  it("reports an empty token purse as a client error", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "No extraction tokens" } });
    const response = await POST(request({ requestId }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "No extraction tokens" });
  });

  it("hides database details on failure", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "private detail" } });
    const response = await POST(request({ requestId }));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not extract shadow" });
  });
});
