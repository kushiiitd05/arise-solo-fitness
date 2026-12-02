// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTrainingState } from "@/lib/demo/trainingState";
import QuestBoard from "./QuestBoard";

vi.mock("@/lib/services/questService", () => ({ getDailyQuests: vi.fn() }));
vi.mock("@/lib/ai/prompts/questPrompt", () => ({ generateQuestLore: async () => null }));
afterEach(() => cleanup());

const layer = (element: HTMLElement) => Number(element.className.match(/(?:^|\s)z-\[(\d+)\]/)?.[1] ?? (element.className.match(/(?:^|\s)z-(\d+)/)?.[1]));

describe("daily quest board", () => {
  it("paints above the navigation bars (z-50) but below toasts (z-[1100])", () => {
    render(<QuestBoard state={createTrainingState()} dispatch={vi.fn()} onClose={vi.fn()} demoMode />);
    const z = layer(screen.getByRole("dialog", { name: "Daily quest board" }));
    expect(z).toBeGreaterThanOrEqual(120);
    expect(z).toBeLessThan(1100);
  });

  it("offers training for every trackable quest and labels timed holds as self-reported seconds", async () => {
    const state = createTrainingState();
    state.dailyQuests = [
      { id: "b", name: "Burpees", icon: "", target: 10, current: 0, xp: 100, completed: false, type: "CUSTOM" },
      { id: "p", name: "Plank (seconds)", icon: "", target: 60, current: 30, xp: 100, completed: false, type: "CUSTOM" },
    ];
    render(<QuestBoard state={state} dispatch={vi.fn()} onClose={vi.fn()} demoMode onTrain={vi.fn()} />);
    expect(await screen.findAllByRole("button", { name: /train this mission/i })).toHaveLength(2);
    expect(screen.getByText(/30 \/ 60 sec/i)).toHaveTextContent(/self-reported timed hold/i);
  });
});
