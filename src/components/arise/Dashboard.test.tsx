// @vitest-environment jsdom
import React, { useReducer } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import Dashboard from "./Dashboard";
import { formatCountdown, secondsUntilUtcReset } from "./Dashboard.countdown";
import DailyReset from "./Dashboard.DailyReset";
import { gameReducer } from "@/lib/gameReducer";
import { createTrainingState } from "@/lib/demo/trainingState";

vi.mock("framer-motion", async () => (await import("@/components/system/motionMock")).motionMock());
beforeEach(() => { vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

function Demo() {
  const [state, dispatch] = useReducer(gameReducer, undefined, createTrainingState);
  return <Dashboard state={state} dispatch={dispatch} demoMode />;
}

describe("daily reset countdown", () => {
  it("counts to the next UTC midnight regardless of the local timezone", () => {
    expect(secondsUntilUtcReset(new Date("2026-12-01T23:59:00.000Z"))).toBe(60);
    expect(secondsUntilUtcReset(new Date("2026-12-01T00:00:00.000Z"))).toBe(86_400);
    expect(formatCountdown(3_661)).toBe("01:01:01");
  });

  it("labels the reset as UTC for cloud hunters", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T22:00:00.000Z"));
    render(<DailyReset />);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText("Resets 00:00 UTC")).toBeTruthy();
    expect(screen.getByText("01:59:59")).toBeTruthy();
  });

  it("does not promise a reset the sandbox never performs", () => {
    render(<Demo />);
    expect(screen.getByText("Sandbox: no daily reset")).toBeTruthy();
  });
});

describe("chapter rewards", () => {
  const fixture = "https://comix.to/title/made-up-fixture/chapter-1";
  const linkResponse = (chapters: unknown[]) => vi.fn().mockResolvedValue({ ok: true, json: async () => ({ chapters }) });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("requests links only once the reader opens, then tracks opened and read", async () => {
    const fetchMock = linkResponse([{ number: 1, url: fixture }]);
    vi.stubGlobal("fetch", fetchMock);
    render(<Demo />);
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /The Awakening.*earned, not opened/i }));
    const reader = screen.getByRole("dialog", { name: "Hunter archive" });
    const link = await within(reader).findByRole("link", { name: /open chapter 1/i });
    expect(link.getAttribute("href")).toBe(fixture);
    link.addEventListener("click", event => event.preventDefault());
    fireEvent.click(link);
    expect(screen.getByRole("button", { name: /The Awakening.*opened, not marked read/i })).toBeTruthy();
    fireEvent.click(within(reader).getByRole("button", { name: "Mark as read" }));
    expect(screen.getByRole("button", { name: /The Awakening.*: read$/i })).toBeTruthy();
    fireEvent.click(within(reader).getByRole("button", { name: "Close hunter archive" }));
    expect(screen.queryByRole("dialog", { name: "Hunter archive" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("opens the 200-chapter log, keeps locked chapters inert and admits missing sources", async () => {
    const fetchMock = linkResponse([]);
    vi.stubGlobal("fetch", fetchMock);
    render(<Demo />);
    expect(screen.getByText("1 / 200")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /open reward log/i }));
    const log = screen.getByRole("dialog", { name: "Reward log" });
    expect(within(log).queryByRole("button", { name: /^Chapter 2\b/ })).toBeNull();
    const row = await within(log).findByRole("button", { name: /^Chapter 1\b.*no source linked$/i });
    fireEvent.click(row);
    const reader = screen.getByRole("dialog", { name: "Hunter archive" });
    expect(within(reader).getByText(/no source linked for chapter 1/i)).toBeTruthy();
    expect(within(reader).queryByRole("link")).toBeNull();
    fireEvent.click(within(reader).getByRole("button", { name: "Close hunter archive" }));
    fireEvent.click(within(log).getByRole("button", { name: "Close reward log" }));
    expect(screen.queryByRole("dialog", { name: "Reward log" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("demo controls", () => {
  it.each([["Open settings", "Settings need a saved hunter"], ["World rankings", "Rankings need a saved hunter"]])(
    "%s explains itself without leaving the demo", (control, title) => {
      render(<Demo />);
      const before = window.location.href;
      fireEvent.click(screen.getAllByRole("button", { name: new RegExp(control, "i") })[0]);
      const dialog = screen.getByRole("dialog", { name: title });
      expect(window.location.href).toBe(before);
      fireEvent.click(within(dialog).getByRole("button", { name: "Stay in demo" }));
      expect(screen.queryByRole("dialog", { name: title })).toBeNull();
    });

  it("shows only achievements the demo state has earned", () => {
    render(<Demo />);
    fireEvent.click(screen.getByRole("button", { name: /achievements/i }));
    expect(screen.getByRole("dialog", { name: "Achievement Hall" }).textContent).toMatch(/1 of 13 unlocked/i);
  });
});

it("runs no inline infinite animation on the status screen", () => {
  const view = render(<Demo />);
  const animated = Array.from(view.container.querySelectorAll<HTMLElement>("[style]"))
    .filter(element => element.style.animation.includes("infinite"));
  expect(animated).toEqual([]);
  expect(view.container.innerHTML).not.toMatch(/animate-pulse|blur-\[150px\]|ARISE_SYSTEM_V4/);
});

describe("quest progress units", () => {
  const withQuests = (): ReturnType<typeof createTrainingState> => {
    const state = createTrainingState();
    return { ...state, dailyQuests: [
      { id: "plank", name: "Plank", icon: "", target: 60, current: 20, xp: 50, completed: false, type: "PLANK" },
      { id: "squats", name: "Squats", icon: "", target: 10, current: 0, xp: 50, completed: false, type: "SQUAT" },
      { id: "run", name: "Running (km)", icon: "", target: 4, current: 0, xp: 50, completed: false, type: "CARDIO" },
    ] };
  };

  it("labels holds in seconds, reps as reps and leaves distance quests as named", () => {
    render(<Dashboard state={withQuests()} dispatch={() => {}} demoMode />);
    // The quest cards are the buttons carrying an explicit accessible label.
    const card = (name: string) => screen.getAllByRole("button", { name: `Train ${name}` }).find(node => node.hasAttribute("aria-label"))!.textContent;
    expect(card("Plank")).toContain("20/60 sec");
    expect(card("Squats")).toContain("0/10 reps");
    expect(card("Running (km)")).toContain("0/4");
    expect(card("Running (km)")).not.toMatch(/reps|sec/);
    expect(screen.getByRole("region", { name: "Hunter mission control" }).textContent).toContain("20 / 60 sec");
  });
});

describe("original story arcs", () => {
  it("shows the milestone storyline in the archive", () => {
    render(<Demo />);
    fireEvent.click(screen.getAllByRole("button", { name: /archive/i })[0]);
    expect(screen.getByRole("heading", { name: "The Held Evening" })).toBeTruthy();
  });
});
