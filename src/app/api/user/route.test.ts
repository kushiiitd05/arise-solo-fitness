import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { from, getUserId, getVerifiedUser, upsert, update, eq } = vi.hoisted(() => ({ from: vi.fn(), getUserId: vi.fn(), getVerifiedUser: vi.fn(), upsert: vi.fn(), update: vi.fn(), eq: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId, getVerifiedUser }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { from } }));
import { PATCH, POST } from "./route";
const request = (body: unknown) => new NextRequest("http://localhost/api/user", { method: "POST", body: JSON.stringify(body) });
const patch = (body: unknown) => new NextRequest("http://localhost/api/user", { method: "PATCH", body: JSON.stringify(body) });
beforeEach(() => {
  vi.clearAllMocks(); getUserId.mockResolvedValue("verified-hunter");
  getVerifiedUser.mockResolvedValue({ id: "verified-hunter", email: "token@arise.invalid" });
  const query = { upsert, update, eq, select: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: { id: "verified-hunter", job_class: "FIGHTER", level: 10 }, error: null }),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(resolve) };
  upsert.mockReturnValue(query); update.mockReturnValue(query); eq.mockReturnValue(query); from.mockReturnValue(query);
});
describe("hunter onboarding", () => {
  it("finishes a trigger-created NONE-class profile without overwriting earned progression", async () => {
    const response = await POST(request({ id: "verified-hunter", username: "Hunter", jobClass: "FIGHTER", level: 99, current_xp: 99999 }));
    expect(response.status).toBe(201);
    expect(update).toHaveBeenCalledExactlyOnceWith({ username: "Hunter", job_class: "FIGHTER", avatar_url: null });
    expect(eq).toHaveBeenCalledWith("job_class", "NONE");
    const created = upsert.mock.calls[0][0];
    expect(created).not.toHaveProperty("level");
    expect(created).not.toHaveProperty("current_xp");
    expect(upsert.mock.calls[0][1]).toEqual({ onConflict: "id", ignoreDuplicates: true });
  });
  it("rejects attempts to create a profile for another identity", async () => {
    expect((await POST(request({ id: "victim", username: "Hunter", jobClass: "FIGHTER" }))).status).toBe(403);
    expect(from).not.toHaveBeenCalled();
  });
  it("rejects an unsupported class before writing", async () => {
    expect((await POST(request({ username: "Hunter", jobClass: "SYSTEM_ADMIN" }))).status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });
  it("requires a verified token", async () => {
    getVerifiedUser.mockResolvedValue(null);
    expect((await POST(request({ username: "Hunter", jobClass: "FIGHTER" }))).status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });
  it("takes the email from the verified token, never from the body", async () => {
    await POST(request({ username: "Hunter", jobClass: "FIGHTER", email: "victim@arise.invalid" }));
    expect(upsert.mock.calls[0][0]).toMatchObject({ id: "verified-hunter", email: "token@arise.invalid" });
  });
  it("stores no client email when the token has none", async () => {
    getVerifiedUser.mockResolvedValue({ id: "verified-hunter", email: null });
    await POST(request({ username: "Hunter", jobClass: "FIGHTER", email: "victim@arise.invalid" }));
    expect(upsert.mock.calls[0][0]).toMatchObject({ email: "" });
  });
  it.each([7, true, { url: "x" }, ["x"], "x".repeat(2049)])("rejects an invalid avatar before writing (%#)", async avatar => {
    expect((await POST(request({ username: "Hunter", jobClass: "FIGHTER", avatar }))).status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });
  it.each([undefined, null, "https://cdn.example/a.png"])("accepts avatar %s", async avatar => {
    expect((await POST(request({ username: "Hunter", jobClass: "FIGHTER", avatar }))).status).toBe(201);
    expect(upsert.mock.calls[0][0]).toMatchObject({ avatar_url: avatar ?? null });
  });
});
describe("profile edits", () => {
  it("rejects any client-chosen title: titles follow the saved rank", async () => {
    expect((await PATCH(patch({ title: "Shadow Monarch" }))).status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });
  it("lets a hunter rename without touching class or progression", async () => {
    const response = await PATCH(patch({ username: "  Jinwoo  " }));
    expect(response.status).toBe(200);
    expect(update).toHaveBeenCalledExactlyOnceWith({ username: "Jinwoo" });
    expect(eq).not.toHaveBeenCalledWith("job_class", "NONE");
  });
  it("only sets a class while the hunter is still NONE", async () => {
    expect((await PATCH(patch({ job_class: "MAGE" }))).status).toBe(200);
    expect(update).toHaveBeenCalledWith({ job_class: "MAGE" });
    expect(eq).toHaveBeenCalledWith("job_class", "NONE");
  });
  it("refuses to change an awakened class", async () => {
    const query = { update, eq, select: vi.fn().mockReturnThis(), maybeSingle: vi.fn()
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: { id: "verified-hunter" }, error: null }) };
    update.mockReturnValue(query); eq.mockReturnValue(query); from.mockReturnValue(query);
    expect((await PATCH(patch({ job_class: "TANK" }))).status).toBe(409);
  });
  it("cannot reset a class back to NONE", async () => {
    expect((await PATCH(patch({ job_class: "NONE" }))).status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });
});
