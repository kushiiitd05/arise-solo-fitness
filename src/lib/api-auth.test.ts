import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { auth: { getUser } } }));
import { getUserId, getVerifiedUser } from "./api-auth";
const request = (authorization?: string) => new NextRequest("http://localhost/api/user", { headers: authorization ? { authorization } : {} });
beforeEach(() => { getUser.mockReset(); });
describe("verified API identity", () => {
  it("rejects absent or malformed bearer credentials without querying auth", async () => {
    expect(await getUserId(request())).toBeNull();
    expect(await getUserId(request("Bearer "))).toBeNull();
    expect(await getUserId(request("Bearer one two"))).toBeNull();
    expect(getUser).not.toHaveBeenCalled();
  });
  it("rejects a UUID masquerading as a token", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: new Error("Invalid JWT") });
    expect(await getUserId(request("Bearer 00000000-0000-0000-0000-000000000001"))).toBeNull();
  });
  it("uses the authenticated user ID returned by Supabase", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "verified-hunter" } }, error: null });
    expect(await getUserId(request("Bearer signed-access-token"))).toBe("verified-hunter");
    expect(getUser).toHaveBeenCalledWith("signed-access-token");
  });
  it("exposes the email recorded on the verified token's account", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "verified-hunter", email: "token@arise.invalid" } }, error: null });
    expect(await getVerifiedUser(request("Bearer signed-access-token"))).toEqual({ id: "verified-hunter", email: "token@arise.invalid" });
    getUser.mockResolvedValue({ data: { user: { id: "verified-hunter" } }, error: null });
    expect(await getVerifiedUser(request("Bearer signed-access-token"))).toEqual({ id: "verified-hunter", email: null });
    expect(await getVerifiedUser(request())).toBeNull();
  });
  it("fails closed when authentication is unavailable", async () => {
    getUser.mockRejectedValue(new Error("Network error"));
    expect(await getUserId(request("Bearer signed-access-token"))).toBeNull();
  });
});
