// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import AchievementHall from "./AchievementHall";
import { achievementStatuses } from "./AchievementHall.progress";
import { initialState, type GameState } from "@/lib/gameReducer";

vi.mock("framer-motion", async () => (await import("@/components/system/motionMock")).motionMock());
afterEach(cleanup);

const fresh = initialState;
const byId = (state: GameState) => new Map(achievementStatuses(state).map(a => [a.id, a]));

describe("achievement progress", () => {
  it("completes nothing for a brand new hunter", () => {
    expect(achievementStatuses(fresh).filter(a => a.completed)).toEqual([]);
  });

  it("marks untracked achievements as unknown instead of inventing a percentage", () => {
    const all = byId(fresh);
    for (const id of ["a4", "a6", "a7", "a8", "a9"]) expect(all.get(id)?.progress).toBeNull();
  });

  it("derives progress from saved state", () => {
    const stats = { ...fresh.stats, totalWorkouts: 3, currentStreak: 2, longestStreak: 15 };
    const state: GameState = {
      ...fresh, stats, shadows: ["igris"],
      workoutHistory: [{ id: "w", xp: 1, exerciseName: "Push-Ups", reps: 40, completedAt: "" }],
      chapters: fresh.chapters.map(c => c.id === "1" ? { ...c, openedAt: "x", readAt: "y" } : c),
    };
    const all = byId(state);
    expect(all.get("a1")?.completed).toBe(true);
    expect(all.get("a2")?.completed).toBe(true);
    expect(all.get("a3")?.progress).toBe(40);
    expect(all.get("a5")?.progress).toBe(50);
    expect(all.get("a10")?.completed).toBe(true);
    expect(all.get("a11")?.progress).toBe(10);
    expect(all.get("a12")?.completed).toBe(true);
    expect(all.get("a13")).toMatchObject({ completed: false, detail: "1 / 200 chapters earned" });
  });

  it("never rounds an unfinished achievement up to complete", () => {
    const status = byId({ ...fresh, stats: { ...fresh.stats, totalWorkouts: 0, longestStreak: 29.9 } }).get("a5");
    expect(status).toMatchObject({ completed: false, progress: 99 });
  });
});

describe("Achievement Hall", () => {
  it("is a labelled dialog that closes with Escape and claims no unearned XP", () => {
    const onClose = vi.fn();
    render(<AchievementHall state={fresh} onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Achievement Hall" });
    expect(within(dialog).getByText(/0 of 13 unlocked/i)).toBeTruthy();
    expect(dialog.textContent).not.toMatch(/XP Earned|CPI/);
    // a3 is also unknown until a push-up session is recorded.
    expect(within(dialog).getAllByText("Not tracked yet").length).toBe(6);
    expect(within(dialog).getByRole("button", { name: "Close achievement hall" })).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
