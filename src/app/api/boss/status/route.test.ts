import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { from, getUserId } = vi.hoisted(() => ({ from: vi.fn(), getUserId: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { from } }));
import { GET } from "./route";

const active = { id: "boss-live", name: "Kasaka", max_hp: 2000, current_hp: 900, participants: 3, expires_at: "2099-01-01T00:00:00Z", xp_reward: 1000 };
const chain = (result: unknown) => {
  const query: Record<string, unknown> = {};
  for (const method of ["select", "gt", "eq", "is", "order", "limit"]) query[method] = vi.fn(() => query);
  query.maybeSingle = vi.fn().mockResolvedValue(result);
  query.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return query;
};
const request = () => new NextRequest("http://localhost/api/boss/status");

beforeEach(() => {
  vi.clearAllMocks();
  getUserId.mockResolvedValue("verified-hunter");
  from.mockImplementation((table: string) => table === "world_bosses"
    ? chain({ data: active, error: null })
    : chain({ data: [
        { boss_id: "boss-live", damage_dealt: 1100, claimed_at: null, world_bosses: { name: "Kasaka", current_hp: 900, xp_reward: 1000 } },
        { boss_id: "boss-old", damage_dealt: 400, claimed_at: null, world_bosses: { name: "Cerberus", current_hp: 0, xp_reward: 2000 } },
      ], error: null }));
});

describe("GET /api/boss/status", () => {
  it("requires a verified session", async () => {
    getUserId.mockResolvedValue(null);
    expect((await GET(request())).status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  it("returns the live raid, this hunter's damage and every defeated raid left to claim", async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      boss: active,
      myDamage: 1100,
      claimable: [{ bossId: "boss-old", name: "Cerberus", xpReward: 2000, damageDealt: 400 }],
      damagePerXp: 5,
      maxSessionDamage: 2500,
      minLevel: 10,
    });
  });

  it("hides database errors", async () => {
    from.mockImplementation(() => chain({ data: null, error: { message: "private detail" } }));
    const response = await GET(request());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not load raid" });
  });
});
