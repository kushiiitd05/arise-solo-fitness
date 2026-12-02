// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { gameReducer } from "@/lib/gameReducer";
import { createTrainingState } from "@/lib/demo/trainingState";
import { createProgressionReceipt, snapshotProgression } from "@/lib/game/progressionReceipt";
import ProgressionSequence from "./ProgressionSequence";

const audio = vi.hoisted(() => ({ success: vi.fn(), level: vi.fn(), reduced: false }));
vi.mock("@/lib/audio", () => ({ getSystemSoundsEnabled: () => false, setSystemSoundsEnabled: vi.fn(), subscribeSystemSounds: () => () => {}, systemAudio: { playSuccess: audio.success, playLevelUp: audio.level } }));
vi.mock("framer-motion", async importOriginal => ({ ...await importOriginal<typeof import("framer-motion")>(), useReducedMotion: () => audio.reduced }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); audio.reduced = false; });
function fixture() {
  const state = createTrainingState();
  state.user.currentXp = 990;
  state.user.stats.totalXpEarned = 990;
  const after = gameReducer(state, { type: "ADD_XP", payload: 40 });
  return createProgressionReceipt(snapshotProgression(state), snapshotProgression(after), { id: "saved-result", workoutXp: 40, questXp: 0 });
}
describe("saved reward presentation", () => {
  it("finishes each XP bar, plays cues once under StrictMode, and never changes its receipt", () => {
    vi.useFakeTimers();
    const receipt = fixture();
    const saved = JSON.stringify(receipt);
    render(<StrictMode><ProgressionSequence receipt={receipt} exercise="Push-ups" reps={4} demoMode onClose={vi.fn()} /></StrictMode>);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1000");
    act(() => { vi.advanceTimersByTime(850); });
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "30");
    act(() => { vi.advanceTimersByTime(850); });
    expect(screen.getByText("LEVEL UP")).toBeInTheDocument();
    expect(audio.success).toHaveBeenCalledOnce();
    expect(audio.level).toHaveBeenCalledOnce();
    expect(JSON.stringify(receipt)).toBe(saved);
  });
  it("skips to the saved balance and can close at any time", () => {
    const close = vi.fn();
    render(<ProgressionSequence receipt={fixture()} exercise="Push-ups" reps={4} demoMode onClose={close} />);
    fireEvent.click(screen.getByRole("button", { name: "Skip animation" }));
    expect(screen.getByText("Saved balance")).toBeVisible();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "30");
    fireEvent.click(screen.getByRole("button", { name: /Return to hunter status/ }));
    expect(close).toHaveBeenCalledOnce();
  });
  it("announces a level gain in a banner above the session details", () => {
    audio.reduced = true;
    render(<ProgressionSequence receipt={fixture()} exercise="Push-ups" reps={4} demoMode onClose={vi.fn()} />);
    const banner = screen.getByRole("status", { name: "Level up" });
    expect(banner).toHaveTextContent(/LEVEL UP.*Level 1.*2.*\+3 stat points/);
    expect(banner.compareDocumentPosition(screen.getByRole("heading", { name: "MISSION CLEARED" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole("heading", { name: /mission/i })).toHaveLength(1);
  });
  it("describes a partial held set without claiming the mission was cleared", () => {
    audio.reduced = true;
    render(<ProgressionSequence receipt={fixture()} exercise="Plank Hold" reps={12} timed cleared={false} demoMode onClose={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "SET SAVED" })).toBeInTheDocument();
    expect(screen.getByText("Plank Hold · 12 seconds")).toBeInTheDocument();
  });
  it("shows the final result immediately when motion is reduced", () => {
    audio.reduced = true;
    render(<ProgressionSequence receipt={fixture()} exercise="Push-ups" reps={4} demoMode onClose={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Skip animation" })).not.toBeInTheDocument();
    expect(screen.getByText("LEVEL UP")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "System sounds" })).toHaveAttribute("aria-checked", "false");
  });
});
