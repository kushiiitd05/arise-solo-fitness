import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { from, limit } = vi.hoisted(() => ({ from: vi.fn(), limit: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { from } }));
import { GET } from "./route";

const request = (query = "") => new NextRequest(`http://localhost/api/leaderboard${query}`);

beforeEach(() => {
  vi.clearAllMocks();
  limit.mockResolvedValue({ data: [{ id: "u1", username: "Jin", avatar_url: null, level: 40, current_xp: 5, hunter_rank: "S", job_class: "FIGHTER", title: "Shadow Monarch" }], error: null });
  const query = { select: vi.fn(() => query), order: vi.fn(() => query), limit };
  from.mockReturnValue(query);
});

describe("GET /api/leaderboard", () => {
  it.each([["", 20], ["?limit=5", 5], ["?limit=100000", 100], ["?limit=0", 1], ["?limit=-3", 1], ["?limit=abc", 20], ["?limit=2.5", 20]])(
    "bounds the page size (%s → %i)", async (query, expected) => {
      expect((await GET(request(query))).status).toBe(200);
      expect(limit).toHaveBeenCalledWith(expected);
    });

  it("ranks hunters in order", async () => {
    const body = await (await GET(request())).json();
    expect(body.leaderboard[0]).toMatchObject({ position: 1, username: "Jin", rank: "S" });
  });

  it("does not leak database error details", async () => {
    limit.mockResolvedValue({ data: null, error: { message: "relation users: permission denied for schema private" } });
    const response = await GET(request());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not load leaderboard" });
  });
});
