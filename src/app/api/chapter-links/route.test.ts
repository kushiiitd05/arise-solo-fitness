import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { readFile } = vi.hoisted(() => ({ readFile: vi.fn() }));
// The real private file is never read by tests.
vi.mock("node:fs/promises", () => ({ readFile, default: { readFile } }));
import { GET } from "./route";

const fixture = (n: number) => `https://comix.to/title/made-up-fixture/chapter-${n}`;
const file = (chapters: unknown, schema: unknown = 1) => JSON.stringify({ schema, note: "fixture", chapters });
const body = async () => (await GET()).json();

beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("ARISE_PRIVATE_LINKS", "1"); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("GET /api/chapter-links", () => {
  it.each(["", "0", "true", "yes"])("never reads the file when ARISE_PRIVATE_LINKS is %j", async value => {
    vi.stubEnv("ARISE_PRIVATE_LINKS", value);
    readFile.mockResolvedValue(file([{ number: 1, url: fixture(1) }]));
    expect(await body()).toEqual({ chapters: [] });
    expect(readFile).not.toHaveBeenCalled();
  });

  it("returns only validated entries and is never cached", async () => {
    readFile.mockResolvedValue(file([{ number: 2, url: fixture(2) }, { number: 3, url: "https://evil.example/3" }]));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ chapters: [{ number: 2, url: fixture(2) }] });
  });

  it.each([
    ["not JSON", "{oops"],
    ["an unknown schema", file([{ number: 1, url: fixture(1) }], 2)],
    ["a bare array", JSON.stringify([{ number: 1, url: fixture(1) }])],
    ["null", "null"],
    ["an oversized file", file([{ number: 1, url: fixture(1) }]) + " ".repeat(300_000)],
  ])("returns an empty list for %s", async (_, contents) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    readFile.mockResolvedValue(contents);
    expect(await body()).toEqual({ chapters: [] });
  });

  it.each(["ENOENT", "EACCES"])("hides paths and errors when reading fails with %s", async code => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    readFile.mockRejectedValue(Object.assign(new Error(`${code}: /Users/someone/private/chapter-links.json`), { code }));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('{"chapters":[]}');
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/private\/|Users/);
  });
});
