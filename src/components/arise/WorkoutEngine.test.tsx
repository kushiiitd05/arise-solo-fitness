// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTrainingState } from "@/lib/demo/trainingState";
import WorkoutEngine from "./WorkoutEngine";

const cloud = vi.hoisted(() => ({ award: vi.fn(), load: vi.fn(), log: vi.fn(), success: vi.fn() }));
vi.mock("@/lib/services/xpService", () => ({ awardXp: cloud.award, logWorkout: cloud.log }));
vi.mock("@/lib/services/userService", () => ({ loadUser: cloud.load }));
vi.mock("@/lib/services/questService", () => ({ getDailyQuests: async () => ({ quests: [] }) }));
vi.mock("@/lib/services/exerciseService", () => ({ getDifficultyMultiplier: () => 1, generateAIOmission: async () => [{ id: "pushup", name: "Push-Ups", type: "PUSHUP", icon: "", muscle: "Chest", xpPerRep: 10 }] }));
vi.mock("@/lib/ai/prompts/workoutPrompt", () => ({ generateWorkoutTagline: async () => null }));
vi.mock("@/lib/vision/repCounter", () => ({ PostureGuard: class {}, EXERCISE_DB: { PUSHUP: {} } }));
vi.mock("@mediapipe/tasks-vision", () => ({ FilesetResolver: {}, PoseLandmarker: {} }));
vi.mock("./ExerciseGuideModal", () => ({ ExerciseGuideModal: () => null }));
vi.mock("@/lib/audio", () => ({ getSystemSoundsEnabled: () => false, setSystemSoundsEnabled: vi.fn(), subscribeSystemSounds: () => () => {}, systemAudio: { playClick: vi.fn(), playDungeon: vi.fn(), playSuccess: cloud.success, playLevelUp: vi.fn() } }));
vi.mock("framer-motion", async importOriginal => ({ ...await importOriginal<typeof import("framer-motion")>(), useReducedMotion: () => true }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function complete() {
  const state = createTrainingState();
  state.user.id = "cloud-hunter";
  state.user.currentXp = 990;
  state.user.stats.totalXpEarned = 990;
  const dispatch = vi.fn();
  render(<WorkoutEngine state={state} dispatch={dispatch} onClose={vi.fn()} initialQuest={{ ...state.dailyQuests[0], current: 9 }} />);
  const start = await screen.findByRole("button", { name: /initialize protocol/i });
  await waitFor(() => expect(start).not.toBeDisabled());
  fireEvent.click(start);
  fireEvent.click(await screen.findByRole("button", { name: "＋ REP" }));
  return dispatch;
}
describe("cloud reward presentation boundary", () => {
  it("waits for the authoritative saved balance and does not award XP from the result", async () => {
    cloud.award.mockResolvedValue({ newLevel: 2 });
    cloud.log.mockResolvedValue(true);
    let finishLoad!: (value: unknown) => void;
    cloud.load.mockImplementation(() => new Promise(resolve => { finishLoad = resolve; }));
    const dispatch = await complete();
    await waitFor(() => expect(cloud.load).toHaveBeenCalledOnce());
    expect(screen.queryByRole("heading", { name: "MISSION CLEARED" })).not.toBeInTheDocument();
    expect(cloud.success).not.toHaveBeenCalled();
    await act(async () => { finishLoad({ user: { level: 2, current_xp: 0, hunter_rank: "E", title: "E-Rank Hunter" }, stats: { available_stat_points: 6, total_xp_earned: 1000, total_workouts_completed: 9 } }); });
    await screen.findByRole("heading", { name: "MISSION CLEARED" });
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    expect(screen.getByText("LEVEL UP")).toBeInTheDocument();
    expect(cloud.award).toHaveBeenCalledExactlyOnceWith("cloud-hunter", 10);
    expect(dispatch.mock.calls.filter(([action]) => action.type === "COMPLETE_WORKOUT")).toHaveLength(1);
  });
  it("does not announce a saved result or play success when the reward fails", async () => {
    cloud.award.mockResolvedValue(null);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const dispatch = await complete();
      await screen.findByRole("heading", { name: "WORKOUT FINISHED" });
      expect(screen.queryByRole("region", { name: "Saved workout result" })).not.toBeInTheDocument();
      expect(cloud.success).not.toHaveBeenCalled();
      expect(dispatch).not.toHaveBeenCalled();
    } finally { log.mockRestore(); }
  });
});
