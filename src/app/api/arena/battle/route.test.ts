import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { rpc, from, getUserId, fetchMock } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), getUserId: vi.fn(), fetchMock: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { rpc, from } }));
vi.stubGlobal("fetch", fetchMock);
vi.mock("@/lib/game/battleEngine", async importOriginal => ({
  ...(await importOriginal<typeof import("@/lib/game/battleEngine")>()),
  rollOutcome: vi.fn().mockReturnValue("WIN"),
  generateOpponentStats: vi.fn().mockReturnValue({ name: "VOID HERALD", rank: "C", stats: { strength: 18, agility: 18, vitality: 18, intelligence: 18 }, baseRating: 1200 }),
}));
import { POST } from "./route";

const requestId = "00000000-0000-4000-8000-0000000000cc";
const request = (body: unknown) => new NextRequest("http://localhost/api/arena/battle", {
  method: "POST", body: JSON.stringify(body), headers: { Authorization: "Bearer signed-token" },
});
const profile = (rank: string) => {
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { hunter_rank: rank, user_stats: { strength: 20, agility: 20, vitality: 20, intelligence: 20 } }, error: null }) };
  from.mockReturnValue(query);
};
const valid = { exercise: "PUSH-UPS", repsSubmitted: 40, requestId, opponentName: "Iron Shadow" };

beforeEach(() => {
  vi.clearAllMocks();
  getUserId.mockResolvedValue("verified-hunter");
  profile("D");
  rpc.mockResolvedValue({ data: { outcome: "WIN", xpChange: 250, ratingChange: 24, newRating: 1024, newLevel: 12, newXp: 400, alreadyRecorded: false }, error: null });
});

describe("POST /api/arena/battle", () => {
  it("returns 401 without a verified session", async () => {
    getUserId.mockResolvedValue(null);
    expect((await POST(request(valid))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    { ...valid, requestId: undefined },
    { ...valid, requestId: "replay" },
    { ...valid, exercise: "BURPEES" },
    { ...valid, repsSubmitted: -1 },
    { ...valid, repsSubmitted: 2.5 },
    { ...valid, repsSubmitted: 251 },
    { repsSubmitted: 30, requestId },
  ])("rejects a battle the server cannot verify: %o", async body => {
    expect((await POST(request(body))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("blocks Rank E hunters on the server, not only in the UI", async () => {
    profile("E");
    const response = await POST(request(valid));
    expect(response.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("saves outcome, rating and XP in one transaction and never forwards the bearer token", async () => {
    const response = await POST(request({ ...valid, xpChange: 99999, outcome: "WIN", opponentRank: "S" }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("record_arena_battle", {
      p_user_id: "verified-hunter", p_request_id: requestId, p_exercise: "PUSH-UPS", p_reps: 40,
      p_opponent_name: "Iron Shadow", p_opponent_rank: "C", p_opponent_rating: 1200, p_outcome: "WIN",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({ xpChange: 250, newRating: 1024, newLevel: 12 });
  });

  it("replaces an unsafe opponent name with the server's", async () => {
    await POST(request({ ...valid, opponentName: "<img src=x onerror=alert(1)>" }));
    expect(rpc.mock.calls[0][1].p_opponent_name).toBe("VOID HERALD");
  });

  it.each([["42501", 403], ["54000", 429], ["22023", 400], ["P0002", 404]])("maps database refusal %s to %i", async (code, status) => {
    rpc.mockResolvedValue({ data: null, error: { code, message: "refused" } });
    expect((await POST(request(valid))).status).toBe(status);
  });

  it("does not leak database errors", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "private detail" } });
    const response = await POST(request(valid));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not save battle" });
  });
});
