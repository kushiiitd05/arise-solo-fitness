// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PUBLISHER_ARCHIVE_URL } from "@/lib/content/storyCatalogue";
import ChapterUnlockCeremony from "./ChapterUnlockCeremony";

vi.mock("framer-motion", async () => (await import("@/components/system/motionMock")).motionMock());
beforeEach(() => { vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function mount(externalUrl: string | null) {
  const dispatch = vi.fn(), onDismiss = vi.fn();
  render(<ChapterUnlockCeremony chapterId="2" chapterTitle="The Double Dungeon" chapterNumber={2} externalUrl={externalUrl} dispatch={dispatch} onDismiss={onDismiss} />);
  return { dispatch, onDismiss };
}

describe("chapter unlock ceremony", () => {
  it("is a modal dialog that takes focus and closes with Escape", () => {
    const { onDismiss } = mount(PUBLISHER_ARCHIVE_URL);
    const dialog = screen.getByRole("dialog", { name: "Chapter unlocked" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("offers a real link to the source and records only that it was opened", () => {
    const { dispatch } = mount(PUBLISHER_ARCHIVE_URL);
    const link = screen.getByRole("link", { name: /publisher archive/i });
    expect(link).toHaveAttribute("href", PUBLISHER_ARCHIVE_URL);
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(document.body.textContent).not.toMatch(/tap to read/i);
    link.addEventListener("click", event => event.preventDefault());
    fireEvent.click(link);
    expect(dispatch).toHaveBeenCalledWith({ type: "OPEN_CHAPTER", payload: { id: "2", at: expect.any(String) } });
    expect(dispatch.mock.calls.some(([action]) => action.type === "MARK_CHAPTER_READ")).toBe(false);
  });

  it("promises nothing tappable when no source is catalogued", () => {
    mount(null);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText(/source not yet available/i)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/tap to read/i);
  });
});
