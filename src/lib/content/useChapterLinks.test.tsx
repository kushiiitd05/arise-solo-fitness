// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useChapterLinks } from "./useChapterLinks";

const fixture = "https://comix.to/title/made-up-fixture/chapter-3";
const ok = (value: unknown) => ({ ok: true, json: async () => value });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("lazy chapter links", () => {
  it("requests nothing until the log or reader is opened, then only once", async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok({ chapters: [{ number: 3, url: fixture }, { number: 4, url: "http://comix.to/x" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const view = renderHook(({ wanted }) => useChapterLinks(wanted), { initialProps: { wanted: false } });
    expect(fetchMock).not.toHaveBeenCalled();
    view.rerender({ wanted: true });
    await waitFor(() => expect(view.result.current.status).toBe("ready"));
    expect(view.result.current.urlFor("3")).toBe(fixture);
    expect(view.result.current.urlFor("4")).toBeNull();
    view.rerender({ wanted: false });
    view.rerender({ wanted: true });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/chapter-links");
  });

  it("reports a failed request and retries the next time it is opened", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(ok({ chapters: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const view = renderHook(({ wanted }) => useChapterLinks(wanted), { initialProps: { wanted: true } });
    await waitFor(() => expect(view.result.current.status).toBe("error"));
    view.rerender({ wanted: false });
    view.rerender({ wanted: true });
    await waitFor(() => expect(view.result.current.status).toBe("ready"));
    expect(view.result.current.urlFor("3")).toBeNull();
  });
});
