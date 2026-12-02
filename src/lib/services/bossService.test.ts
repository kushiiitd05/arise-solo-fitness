import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock supabase module to prevent env-var crash at import time
vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn(() => ({ select: vi.fn(), update: vi.fn(), insert: vi.fn(), eq: vi.fn() })),
    channel: vi.fn(() => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn() })),
  },
}));

// Authenticated API calls carry a signed access token.
vi.mock("@/lib/api-client", () => ({ getAuthHeaders: vi.fn().mockResolvedValue({ Authorization: "Bearer signed-access-token", "Content-Type": "application/json" }) }));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

const service = await import("@/lib/services/bossService");
const { BOSS_RANK_XP, awardRaidReward, getRaidStatus, spawnDailyBoss } = service;

describe("BOSS_RANK_XP", () => {
  it("E rank awards 200 XP", () => expect(BOSS_RANK_XP["E"]).toBe(200));
  it("D rank awards 500 XP", () => expect(BOSS_RANK_XP["D"]).toBe(500));
  it("C rank awards 1000 XP", () => expect(BOSS_RANK_XP["C"]).toBe(1_000));
  it("B rank awards 2000 XP", () => expect(BOSS_RANK_XP["B"]).toBe(2_000));
  it("A rank awards 5000 XP", () => expect(BOSS_RANK_XP["A"]).toBe(5_000));
  it("S rank awards 10000 XP", () => expect(BOSS_RANK_XP["S"]).toBe(10_000));
  it("MONARCH rank awards 10000 XP", () => expect(BOSS_RANK_XP["MONARCH"]).toBe(10_000));
});

describe("raid damage", () => {
  it("has no client damage call: workouts strike the boss on the server", () => {
    expect("dealDamage" in service).toBe(false);
  });
});

describe("awardRaidReward", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ xpEarned: 1000, alreadyClaimed: false, extraction_tokens: 2, chapter_newly_unlocked: true, chapters_unlocked: 2, newLevel: 12, newXp: 300 }) });
  });

  it("claims the specific cleared boss and returns the server's XP", async () => {
    const result = await awardRaidReward("user-123", "cleared-boss-id");
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/boss/complete");
    expect(opts.headers.Authorization).toBe("Bearer signed-access-token");
    expect(opts.method).toBe("POST");
    expect(JSON.parse(opts.body)).toEqual({ bossId: "cleared-boss-id" });
    expect(result).toMatchObject({ xpEarned: 1000, extraction_tokens: 2, chapter_newly_unlocked: true, chapters_unlocked: 2, newLevel: 12 });
  });

  it("does nothing for local-user or without a boss", async () => {
    expect(await awardRaidReward("local-user", "boss")).toBeNull();
    expect(await awardRaidReward("user-123", "")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns null when the claim is refused", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: "No recorded contribution to this raid" }) });
    expect(await awardRaidReward("user-123", "boss")).toBeNull();
  });
});

describe("raid status and daily spawn", () => {
  beforeEach(() => fetchMock.mockReset());

  it("reads the raid status through the signed API", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ boss: null, myDamage: 0, claimable: [], damagePerXp: 5, maxSessionDamage: 2500, minLevel: 10 }) });
    expect(await getRaidStatus()).toMatchObject({ boss: null, claimable: [] });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/boss/status");
  });

  it("asks the server to open today's raid", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ boss: { id: "boss-1" } }) });
    expect(await spawnDailyBoss()).toEqual({ id: "boss-1" });
    expect(fetchMock.mock.calls[0]).toEqual(["/api/boss/spawn", expect.objectContaining({ method: "POST" })]);
  });
});
