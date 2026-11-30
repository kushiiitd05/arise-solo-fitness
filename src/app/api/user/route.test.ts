import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { from, getUserId, upsert, update, eq } = vi.hoisted(() => ({ from: vi.fn(), getUserId: vi.fn(), upsert: vi.fn(), update: vi.fn(), eq: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ getUserId }));
vi.mock("@/lib/supabase-server", () => ({ supabaseServer: { from } }));
import { POST } from "./route";
const request = (body: unknown) => new NextRequest("http://localhost/api/user", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => {
  vi.clearAllMocks(); getUserId.mockResolvedValue("verified-hunter");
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
});
