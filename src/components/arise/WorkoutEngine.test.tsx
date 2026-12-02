// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTrainingState } from "@/lib/demo/trainingState";
import type { DailyQuest } from "@/lib/gameReducer";
import WorkoutEngine from "./WorkoutEngine";

const cloud = vi.hoisted(() => ({ save: vi.fn(), load: vi.fn(), success: vi.fn() }));
vi.mock("@/lib/services/xpService", () => ({ saveWorkoutSession: cloud.save }));
vi.mock("@/lib/services/userService", () => ({ loadUser: cloud.load }));
vi.mock("@/lib/services/questService", () => ({ getDailyQuests: async () => ({ quests: [] }) }));
vi.mock("@/lib/services/exerciseService", () => ({ getDifficultyMultiplier: () => 1, generateAIOmission: async () => [{ id: "pushup", name: "Push-Ups", type: "PUSHUP", icon: "", muscle: "Chest", xpPerRep: 10 }] }));
vi.mock("@/lib/ai/prompts/workoutPrompt", () => ({ generateWorkoutTagline: async () => null }));
vi.mock("@/lib/vision/repCounter", () => ({ PostureGuard: class {}, EXERCISE_DB: { PUSHUP: {} } }));
vi.mock("@mediapipe/tasks-vision", () => ({ FilesetResolver: {}, PoseLandmarker: {} }));
vi.mock("./ExerciseGuideModal", () => ({ ExerciseGuideModal: () => null }));
vi.mock("@/lib/audio", () => ({ getSystemSoundsEnabled: () => false, setSystemSoundsEnabled: vi.fn(), subscribeSystemSounds: () => () => {}, systemAudio: { playClick: vi.fn(), playDungeon: vi.fn(), playSuccess: cloud.success, playLevelUp: vi.fn(), playHit: vi.fn(), playFinisher: vi.fn() } }));
vi.mock("framer-motion", async importOriginal => ({ ...await importOriginal<typeof import("framer-motion")>(), useReducedMotion: () => true }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const saved = (changes = {}) => ({ xpAwarded: 10, unitsAccepted: 1, capped: false, alreadyAwarded: false, questXp: 0, quests: [], allCompleted: false, chaptersUnlocked: null, chapterNewlyUnlocked: false, levelsGained: 1, newLevel: 2, prevLevel: 1, newRank: "E", prevRank: "E", statPointsAwarded: 3, newXp: 0, ...changes });
const savedProfile = { user: { level: 2, current_xp: 0, hunter_rank: "E", title: "E-Rank Hunter" }, stats: { available_stat_points: 6, total_xp_earned: 1000, total_workouts_completed: 9 } };

async function begin(quest: Partial<DailyQuest> = { current: 9 }) {
  const state = createTrainingState();
  state.user.id = "cloud-hunter";
  state.user.currentXp = 990;
  state.user.stats.totalXpEarned = 990;
  const dispatch = vi.fn();
  render(<WorkoutEngine state={state} dispatch={dispatch} onClose={vi.fn()} initialQuest={{ ...state.dailyQuests[0], ...quest }} />);
  const start = await screen.findByRole("button", { name: /initialize protocol/i });
  await waitFor(() => expect(start).not.toBeDisabled());
  fireEvent.click(start);
  return dispatch;
}
async function complete() {
  const dispatch = await begin();
  fireEvent.click(await screen.findByRole("button", { name: "＋ REP" }));
  return dispatch;
}
describe("cloud reward presentation boundary", () => {
  it("waits for the authoritative saved balance and does not award XP from the result", async () => {
    cloud.save.mockResolvedValue(saved());
    let finishLoad!: (value: unknown) => void;
    cloud.load.mockImplementation(() => new Promise(resolve => { finishLoad = resolve; }));
    const dispatch = await complete();
    await waitFor(() => expect(cloud.load).toHaveBeenCalledOnce());
    expect(screen.queryByRole("heading", { name: "MISSION CLEARED" })).not.toBeInTheDocument();
    expect(cloud.success).not.toHaveBeenCalled();
    await act(async () => { finishLoad(savedProfile); });
    await screen.findByRole("heading", { name: "MISSION CLEARED" });
    expect(screen.getByRole("progressbar", { name: "Saved level XP" })).toHaveAttribute("aria-valuenow", "0");
    expect(screen.getByText("LEVEL UP")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { name: /mission (cleared|complete)/i })).toHaveLength(1);
    expect(cloud.save).toHaveBeenCalledExactlyOnceWith("cloud-hunter", { exerciseId: "pushup", unit: "REPS", units: 1, requestId: expect.stringMatching(UUID), activeSeconds: expect.any(Number) });
    expect(dispatch.mock.calls.filter(([action]) => action.type === "COMPLETE_WORKOUT")).toHaveLength(1);
  });
  it("does not announce a saved result or play success when the reward fails", async () => {
    cloud.save.mockResolvedValue(null);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const dispatch = await complete();
      await screen.findByRole("heading", { name: "WORKOUT FINISHED" });
      expect(screen.getByText("Not saved. No XP or loot.")).toBeInTheDocument();
      expect(screen.queryByText("+0")).not.toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Saved workout result" })).not.toBeInTheDocument();
      expect(cloud.success).not.toHaveBeenCalled();
      expect(dispatch).not.toHaveBeenCalled();
    } finally { log.mockRestore(); }
  });
  it("retries a failed save with the same request ID so the session cannot be counted twice", async () => {
    cloud.save.mockResolvedValueOnce(null).mockResolvedValueOnce(saved());
    cloud.load.mockResolvedValue(savedProfile);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await complete();
      fireEvent.click(await screen.findByRole("button", { name: /retry save/i }));
      await screen.findByRole("heading", { name: "MISSION CLEARED" });
      expect(cloud.save).toHaveBeenCalledTimes(2);
      const [[, first], [, second]] = cloud.save.mock.calls;
      expect(second).toEqual(first);
    } finally { log.mockRestore(); }
  });
});

describe("sandbox daily plan", () => {
  it("unlocks the next chapter when the planned set clears the whole day", async () => {
    const base = createTrainingState();
    const state = { ...base, dailyQuests: [{ ...base.dailyQuests[0], current: 9 }] };
    const dispatch = vi.fn(), onChapterUnlocked = vi.fn(), onClose = vi.fn();
    render(<WorkoutEngine state={state} dispatch={dispatch} onClose={onClose} onChapterUnlocked={onChapterUnlocked} demoMode initialQuest={state.dailyQuests[0]} />);
    const start = await screen.findByRole("button", { name: /initialize protocol/i });
    await waitFor(() => expect(start).not.toBeDisabled());
    fireEvent.click(start);
    fireEvent.click(await screen.findByRole("button", { name: "＋ REP" }));
    await screen.findByRole("heading", { name: "MISSION CLEARED" });
    expect(screen.getByText("New training chapter unlocked.")).toBeInTheDocument();
    expect(onChapterUnlocked).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /return to hunter status/i }));
    expect(onChapterUnlocked).toHaveBeenCalledExactlyOnceWith(2);
    expect(cloud.save).not.toHaveBeenCalled();
  });
});

describe("ending a set early", () => {
  it("saves the reps already done instead of discarding them", async () => {
    cloud.save.mockResolvedValue(saved({ xpAwarded: 30, unitsAccepted: 3, levelsGained: 0, newLevel: 1, statPointsAwarded: 0, newXp: 1020 }));
    cloud.load.mockResolvedValue({ user: { level: 1, current_xp: 1020, hunter_rank: "E", title: "E-Rank Hunter" }, stats: { available_stat_points: 3, total_xp_earned: 1020, total_workouts_completed: 9 } });
    await begin({ current: 0 });
    const endSet = await screen.findByRole("button", { name: /end set/i });
    expect(endSet).toBeDisabled();
    const rep = screen.getByRole("button", { name: "＋ REP" });
    fireEvent.click(rep); fireEvent.click(rep); fireEvent.click(rep);
    fireEvent.click(endSet);
    await waitFor(() => expect(cloud.save).toHaveBeenCalledOnce());
    expect(cloud.save.mock.calls[0][1]).toMatchObject({ exerciseId: "pushup", unit: "REPS", units: 3 });
    await screen.findByRole("heading", { name: "SET SAVED" });
    expect(screen.getByText(/set ended at 3 of 10 reps/i)).toBeInTheDocument();
  });
});

describe("automatic combat from logged work", () => {
  const hp = () => Number(screen.getByRole("progressbar", { name: "Gate Warden HP" }).getAttribute("aria-valuenow"));

  it("lowers enemy HP for each logged rep without any attack control", async () => {
    await begin({ current: 0 });
    expect(hp()).toBe(1000);
    fireEvent.click(await screen.findByRole("button", { name: "＋ REP" }));
    expect(hp()).toBe(900);
    expect(screen.queryByRole("button", { name: /attack|dodge/i })).not.toBeInTheDocument();
  });

  it("stages a self-reported set that can be undone before it counts", async () => {
    await begin({ current: 0 });
    fireEvent.change(await screen.findByRole("spinbutton", { name: "Set size" }), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Log a set of 4" }));
    expect(screen.getByText(/4 reps · self-reported · not counted yet/i)).toBeInTheDocument();
    expect(hp()).toBe(1000);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.queryByText(/not counted yet/i)).not.toBeInTheDocument();
    expect(hp()).toBe(1000);
    fireEvent.click(screen.getByRole("button", { name: "Log a set of 4" }));
    fireEvent.click(screen.getByRole("button", { name: "Add 4 reps" }));
    expect(hp()).toBe(600);
    expect(screen.getByRole("button", { name: /end set and save 4 reps/i })).toBeEnabled();
    expect(cloud.save).not.toHaveBeenCalled();
  });

  it("never logs more than the prescribed target in one set, and the finisher saves", async () => {
    cloud.save.mockResolvedValue(saved({ xpAwarded: 100, unitsAccepted: 10 }));
    cloud.load.mockResolvedValue(savedProfile);
    await begin({ current: 0 });
    fireEvent.change(await screen.findByRole("spinbutton", { name: "Set size" }), { target: { value: "999" } });
    fireEvent.click(screen.getByRole("button", { name: "Log a set of 10" }));
    fireEvent.click(screen.getByRole("button", { name: "Add 10 reps" }));
    await waitFor(() => expect(cloud.save).toHaveBeenCalledOnce());
    expect(cloud.save.mock.calls[0][1]).toMatchObject({ units: 10 });
    await screen.findByText(/Gate Warden defeated · saved/i);
    expect(hp()).toBe(0);
  });

  it("drops the Space bar hint on touch screens", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(pointer: coarse)", addEventListener: () => {}, removeEventListener: () => {} }));
    try {
      await begin({ current: 0 });
      await screen.findByRole("button", { name: "＋ REP" });
      expect(screen.queryByText(/space bar/i)).not.toBeInTheDocument();
    } finally { vi.unstubAllGlobals(); }
  });

  it("keeps the Space bar hint where there is a keyboard", async () => {
    await begin({ current: 0 });
    expect(await screen.findByText(/space bar = \+1 rep/i)).toBeInTheDocument();
  });
});

describe("timed hold quests", () => {
  it("logs a plank as a clearly labelled self-reported timed hold, saved in seconds", async () => {
    cloud.save.mockResolvedValue(saved({ unitsAccepted: 1 }));
    cloud.load.mockResolvedValue(savedProfile);
    await begin({ id: "dq-plank", name: "Plank (seconds)", type: "CUSTOM", target: 30, current: 0 });
    expect((await screen.findAllByText(/self-reported timed hold/i)).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "＋ REP" })).not.toBeInTheDocument();
    const endSet = screen.getByRole("button", { name: /end set/i });
    await waitFor(() => expect(endSet).not.toBeDisabled(), { timeout: 2500 });
    fireEvent.click(endSet);
    await waitFor(() => expect(cloud.save).toHaveBeenCalledOnce());
    expect(cloud.save.mock.calls[0][1]).toMatchObject({ exerciseId: "plank", unit: "SECONDS" });
    expect(cloud.save.mock.calls[0][1].units).toBeGreaterThanOrEqual(1);
  });
});
