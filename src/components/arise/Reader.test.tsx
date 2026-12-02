// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Reader from "./Reader";
import { initialState } from "@/lib/gameReducer";
import { unlockedChapters } from "@/lib/content/rewardProgress";

vi.mock("framer-motion", async () => (await import("@/components/system/motionMock")).motionMock());
afterEach(cleanup);
const noop = () => {};
const earned = unlockedChapters(initialState.chapters, 200);
const fixture = "https://comix.to/title/made-up-fixture/chapter-57";
const props = { onClose: noop, onOpen: noop, onMarkRead: noop, sourceUrl: null, linkStatus: "ready" as const };

describe("Reader", () => {
  it("gives every chapter its own entry without clamping", () => {
    for (const index of [0, 3, 4, 56, 199]) {
      const view = render(<Reader {...props} chapter={earned[index]} />);
      expect(view.getByRole("heading").textContent).toBe(earned[index].title);
      expect(view.getByRole("dialog").textContent).toContain(`Chapter ${index + 1} ·`);
      view.unmount();
    }
  });

  it("records opening separately from reading", () => {
    const onOpen = vi.fn(), onMarkRead = vi.fn();
    const view = render(<Reader {...props} chapter={earned[56]} sourceUrl={fixture} onOpen={onOpen} onMarkRead={onMarkRead} />);
    const link = screen.getByRole("link", { name: /open chapter 57/i });
    expect(link.getAttribute("href")).toBe(fixture);
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByRole("button", { name: "Mark as read" }).hasAttribute("disabled")).toBe(true);
    link.addEventListener("click", event => event.preventDefault());
    fireEvent.click(link);
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onMarkRead).not.toHaveBeenCalled();
    view.rerender(<Reader {...props} chapter={{ ...earned[56], openedAt: "x" }} sourceUrl={fixture} onOpen={onOpen} onMarkRead={onMarkRead} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
    expect(onMarkRead).toHaveBeenCalledOnce();
  });

  it("says plainly that no source is linked and offers nothing to open", () => {
    const view = render(<Reader {...props} chapter={earned[56]} />);
    expect(view.queryByRole("link")).toBeNull();
    expect(view.getByText(/no source linked for chapter 57/i)).toBeTruthy();
    expect(view.queryByRole("button", { name: "Mark as read" })).toBeNull();
  });

  it("still lets an already opened chapter be marked read when its link is gone", () => {
    const view = render(<Reader {...props} chapter={{ ...earned[56], openedAt: "x" }} />);
    expect(view.getByRole("button", { name: "Mark as read" }).hasAttribute("disabled")).toBe(false);
  });

  it.each([["loading", /checking for a linked source/i], ["error", /could not be loaded/i]] as const)("is honest while links are %s", (linkStatus, text) => {
    const view = render(<Reader {...props} chapter={earned[56]} linkStatus={linkStatus} />);
    expect(view.queryByRole("link")).toBeNull();
    expect(view.getByText(text)).toBeTruthy();
    expect(view.queryByText(/no source linked/i)).toBeNull();
  });

  it("never links a locked chapter or an address that fails validation", () => {
    const view = render(<Reader {...props} chapter={initialState.chapters[1]} sourceUrl={fixture} />);
    expect(view.queryByRole("link")).toBeNull();
    view.rerender(<Reader {...props} chapter={earned[56]} sourceUrl="javascript:alert(1)" />);
    expect(view.queryByRole("link")).toBeNull();
  });
});
