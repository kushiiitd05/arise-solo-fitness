// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Reader from "./Reader";
import { initialState } from "@/lib/gameReducer";
import { PUBLISHER_ARCHIVE_URL, REWARD_CHAPTERS } from "@/lib/content/storyCatalogue";

vi.mock("framer-motion", async () => (await import("@/components/system/motionMock")).motionMock());
afterEach(cleanup);
const noop = () => {};
const earned = initialState.chapters.map(c => ({ ...c, unlocked: true }));

describe("Reader", () => {
  it("gives every reward chapter its own entry without clamping", () => {
    const headings = earned.map(chapter => {
      const view = render(<Reader chapter={chapter} onClose={noop} onOpen={noop} onMarkRead={noop} />);
      const text = view.getByRole("heading").textContent;
      view.unmount();
      return text;
    });
    expect(headings).toEqual(REWARD_CHAPTERS.map(c => c.title));
  });

  it("records opening separately from reading", () => {
    const onOpen = vi.fn(), onMarkRead = vi.fn();
    const view = render(<Reader chapter={earned[3]} onClose={noop} onOpen={onOpen} onMarkRead={onMarkRead} />);
    const link = screen.getByRole("link", { name: /publisher archive/i });
    expect(link.getAttribute("href")).toBe(PUBLISHER_ARCHIVE_URL);
    expect(screen.getByRole("button", { name: "Mark as read" }).hasAttribute("disabled")).toBe(true);
    link.addEventListener("click", event => event.preventDefault());
    fireEvent.click(link);
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onMarkRead).not.toHaveBeenCalled();
    view.rerender(<Reader chapter={{ ...earned[3], openedAt: "x" }} onClose={noop} onOpen={onOpen} onMarkRead={onMarkRead} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
    expect(onMarkRead).toHaveBeenCalledOnce();
  });

  it("offers no link for a locked or uncatalogued chapter", () => {
    const view = render(<Reader chapter={initialState.chapters[1]} onClose={noop} onOpen={noop} onMarkRead={noop} />);
    expect(view.queryByRole("link")).toBeNull();
    view.rerender(<Reader chapter={{ id: "99", title: "Unknown", unlocked: true }} onClose={noop} onOpen={noop} onMarkRead={noop} />);
    expect(view.queryByRole("link")).toBeNull();
    expect(view.getByText(/no verified source/i)).toBeTruthy();
  });
});
