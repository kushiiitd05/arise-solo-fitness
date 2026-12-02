import { beforeEach, describe, expect, it, vi } from "vitest";
const { from, getAuthHeaders, fetchMock } = vi.hoisted(() => ({ from: vi.fn(), getAuthHeaders: vi.fn(), fetchMock: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { from } }));
vi.mock("@/lib/api-client", () => ({ getAuthHeaders }));
import { checkPenaltyZone } from "./questService";
const headers = { Authorization: "Bearer signed-token", "Content-Type": "application/json" };
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal("fetch", fetchMock);
  getAuthHeaders.mockResolvedValue(headers);
});
describe("missed-day penalty client", () => {
  it("asks the server and never writes quest rows from the browser", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ penalty: true, currentStreak: 0 }) });
    expect(await checkPenaltyZone("hunter")).toBe(true);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/quests/penalty", { method: "POST", headers });
    expect(from).not.toHaveBeenCalled();
  });
  it("treats any server answer other than an explicit penalty as no penalty", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ penalty: "yes" }) });
    expect(await checkPenaltyZone("hunter")).toBe(false);
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ penalty: true }) });
    expect(await checkPenaltyZone("hunter")).toBe(false);
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await checkPenaltyZone("hunter")).toBe(false);
  });
  it("never contacts cloud services for the training sandbox", async () => {
    expect(await checkPenaltyZone("local-user")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
