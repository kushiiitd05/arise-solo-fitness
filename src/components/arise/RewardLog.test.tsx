// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import RewardLog from "./RewardLog";
import ChapterLog from "./Dashboard.ChapterLog";
import { initialState } from "@/lib/gameReducer";
import { unlockedChapters } from "@/lib/content/rewardProgress";
import type { ChapterLinks } from "@/lib/content/useChapterLinks";

beforeEach(() => { vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const links: ChapterLinks = { status: "ready", urlFor: id => id === "43" ? "https://comix.to/title/made-up-fixture/chapter-43" : null };
const chapters = unlockedChapters(initialState.chapters, 43);
const mount = (list = chapters, onSelect = vi.fn(), onClose = vi.fn()) => {
  render(<RewardLog chapters={list} links={links} planCleared={false} onSelect={onSelect} onClose={onClose} />);
  return { onSelect, onClose, log: screen.getByRole("dialog", { name: "Reward log" }) };
};
const rows = (log: HTMLElement) => within(log).queryAllByRole("button", { name: /^Chapter \d+/ });

describe("reward log", () => {
  it("shows progress, the next unlock and the range holding the latest chapter", () => {
    const { log } = mount();
    expect(within(log).getByText("43 / 200")).toBeTruthy();
    expect(within(log).getByRole("progressbar", { name: "Story chapters earned" }).getAttribute("aria-valuenow")).toBe("43");
    expect(within(log).getByText(/next: chapter 44/i)).toBeTruthy();
    expect(within(log).getByRole("button", { name: /chapters 41 to 60/i }).getAttribute("aria-pressed")).toBe("true");
    expect(rows(log)).toHaveLength(3);
    expect(within(within(log).getByRole("list", { name: "Locked chapters" })).getAllByRole("listitem")).toHaveLength(17);
    expect(within(log).getByText("Chapter 44, locked")).toBeTruthy();
  });

  it("renders at most one range of twenty at a time and pages between ranges", () => {
    const { log } = mount();
    fireEvent.click(within(log).getByRole("button", { name: /chapters 1 to 20/i }));
    expect(rows(log)).toHaveLength(20);
    expect(within(log).getByRole("button", { name: "Previous range" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(within(log).getByRole("button", { name: "Next range" }));
    expect(rows(log)[0].getAttribute("aria-label")).toMatch(/^Chapter 21\b/);
    fireEvent.click(within(log).getByRole("button", { name: /chapters 181 to 200/i }));
    expect(rows(log)).toHaveLength(0);
    expect(within(log).getByRole("button", { name: "Next range" }).hasAttribute("disabled")).toBe(true);
  });

  it("jumps to the latest earned chapter and focuses it", () => {
    const { log, onSelect } = mount();
    fireEvent.click(within(log).getByRole("button", { name: /chapters 181 to 200/i }));
    fireEvent.click(within(log).getByRole("button", { name: /jump to latest/i }));
    const latest = within(log).getByRole("button", { name: /^Chapter 43\b/ });
    expect(document.activeElement).toBe(latest);
    fireEvent.click(latest);
    expect(onSelect).toHaveBeenCalledWith("43");
  });

  it("keeps earned, opened, read and missing-source states visible", () => {
    const marked = chapters.map(c => c.id === "41" ? { ...c, openedAt: "a" } : c.id === "42" ? { ...c, openedAt: "a", readAt: "b" } : c);
    const { log } = mount(marked);
    expect(within(log).getByRole("button", { name: /^Chapter 41.*opened, not marked read, no source linked$/i })).toBeTruthy();
    expect(within(log).getByRole("button", { name: /^Chapter 42.*: read, no source linked$/i })).toBeTruthy();
    expect(within(log).getByRole("button", { name: /^Chapter 43.*earned, not opened$/i })).toBeTruthy();
  });

  it("closes with Escape and runs no idle animation", () => {
    const { log, onClose } = mount();
    expect(log.outerHTML).not.toMatch(/animate-|infinite/);
    fireEvent.keyDown(log, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("dashboard reward summary", () => {
  it("lists only the latest few earned chapters and opens the full log", () => {
    const onSelect = vi.fn(), onOpenLog = vi.fn();
    render(<ChapterLog chapters={chapters} planCleared onSelect={onSelect} onOpenLog={onOpenLog} />);
    expect(screen.getByText("43 / 200")).toBeTruthy();
    expect(screen.getByText(/today's plan is cleared/i)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Chapter \d+/ }).map(b => b.getAttribute("aria-label")!.match(/\d+/)![0])).toEqual(["43", "42", "41"]);
    fireEvent.click(screen.getByRole("button", { name: /open reward log/i }));
    expect(onOpenLog).toHaveBeenCalledOnce();
  });
});
