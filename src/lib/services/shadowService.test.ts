import { beforeEach, describe, expect, it, vi } from "vitest";

const { insert, from } = vi.hoisted(() => {
  const insert = vi.fn();
  return { insert, from: vi.fn(() => ({ insert, select: vi.fn().mockReturnThis(), eq: vi.fn().mockResolvedValue({ data: [], error: null }) })) };
});
vi.mock("@/lib/supabase", () => ({ supabase: { from } }));
vi.mock("@/lib/api-client", () => ({ getAuthHeaders: vi.fn().mockResolvedValue({ Authorization: "Bearer signed", "Content-Type": "application/json" }) }));
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
const service = await import("./shadowService");

const requestId = "00000000-0000-4000-8000-0000000000bb";

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: true, complete: false, extraction_tokens: 2, shadow: { id: "s", name: "Igris", rank: "S", image: "x" } }) });
});

describe("extractShadow", () => {
  it("routes extraction through the signed API with a request ID and never writes user_shadows", async () => {
    const result = await service.extractShadow(requestId);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/shadows/extract");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer signed");
    expect(JSON.parse(init.body)).toEqual({ requestId });
    expect(insert).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: true, data: { success: true, extraction_tokens: 2 } });
  });

  it("surfaces the server's refusal", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: "No extraction tokens" }) });
    expect(await service.extractShadow(requestId)).toEqual({ ok: false, error: "No extraction tokens", retryable: false });
  });

  it("marks a network failure as retryable with the same request ID", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect(await service.extractShadow(requestId)).toMatchObject({ ok: false, retryable: true });
  });

  it("no longer exports a direct client insert", () => {
    expect("saveExtractedShadow" in service).toBe(false);
  });
});
