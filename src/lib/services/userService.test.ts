import { beforeEach, describe, expect, it, vi } from "vitest";
// Every Supabase table call from these browser services is recorded; none may write.
const { from, getAuthHeaders, fetchMock } = vi.hoisted(() => ({ from: vi.fn(), getAuthHeaders: vi.fn(), fetchMock: vi.fn() }));
const chain = (rows: unknown[]) => {
  const query: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "limit", "ilike", "maybeSingle"]) query[method] = vi.fn(() => query);
  query.then = (resolve: (value: unknown) => unknown) => resolve({ data: rows, error: null });
  for (const method of ["insert", "update", "upsert", "delete"]) query[method] = vi.fn(() => { throw new Error(`client ${method} attempted`); });
  return query;
};
vi.mock("@/lib/supabase", () => ({ supabase: { from } }));
vi.mock("@/lib/api-client", () => ({ getAuthHeaders }));
import * as inventoryService from "./inventoryService";
import { createUser } from "./userService";
import { resolveGuildBattle } from "./guildBattleService";

beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal("fetch", fetchMock);
  from.mockImplementation(() => chain([]));
  getAuthHeaders.mockResolvedValue({ Authorization: "Bearer t", "Content-Type": "application/json" });
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ response: "" }) });
});

describe("browser services never write protected tables", () => {
  it("no longer seeds the item catalog or grants starter items from the browser", () => {
    expect("seedStarterItems" in inventoryService).toBe(false);
    expect("grantStarterItemsToUser" in inventoryService).toBe(false);
  });
  it("registers a hunter through server routes only; starter items are granted at signup by the database", async () => {
    expect(await createUser({ id: "hunter", username: "Jin", email: "j@example.invalid", jobClass: "FIGHTER" })).toEqual({ success: true });
    expect(from).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/user", "/api/quests/daily"]);
  });
  it("does not save guild battle XP or history from the browser", async () => {
    const enemy = { name: "Iron Fang Order", rank: "E", level: 1, power: 150, specialty: "x", weakness: "y", narrative: "z" };
    const result = await resolveGuildBattle("hunter", 5, "E", enemy);
    expect(from).not.toHaveBeenCalled();
    expect(result.xpReward).toBe(0);
  });
});
