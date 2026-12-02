// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChapterUnlockCeremony from "./ChapterUnlockCeremony";

vi.mock("framer-motion", async () => (await import("@/components/system/motionMock")).motionMock());
beforeEach(() => { vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function mount() {
  const dispatch = vi.fn(), onDismiss = vi.fn(), onRead = vi.fn();
  render(<ChapterUnlockCeremony chapterTitle="Story chapter 137" chapterNumber={137} dispatch={dispatch} onDismiss={onDismiss} onRead={onRead} />);
  return { dispatch, onDismiss, onRead };
}

describe("chapter unlock ceremony", () => {
  it("is a modal dialog that takes focus and closes with Escape", () => {
    const { onDismiss } = mount();
    const dialog = screen.getByRole("dialog", { name: "Chapter unlocked" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("shows how far through the 200 chapters the new one is", () => {
    mount();
    expect(screen.getByText("CHAPTER 137 / 200")).toBeInTheDocument();
  });

  it("hands over to the reader without fetching links or claiming anything was opened", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { dispatch, onRead } = mount();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /view in reader/i }));
    expect(onRead).toHaveBeenCalledOnce();
    expect(dispatch.mock.calls.map(([action]) => action.type)).toEqual(["ADD_NOTIFICATION"]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toMatch(/tap to read/i);
  });
});
