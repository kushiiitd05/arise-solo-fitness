// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTrainingState } from "@/lib/demo/trainingState";

const { getRaidStatus, spawnDailyBoss, awardRaidReward } = vi.hoisted(() => ({
  getRaidStatus: vi.fn(), spawnDailyBoss: vi.fn(), awardRaidReward: vi.fn(),
}));
vi.mock("@/lib/services/bossService", () => ({
  getRaidStatus, spawnDailyBoss, awardRaidReward,
  subscribeToBossUpdates: vi.fn(() => ({ unsubscribe: vi.fn() })),
}));
vi.mock("@/lib/ai/prompts/bossPrompt", () => ({ generateBossBlurb: async () => null }));
import BossEvent from "./BossEvent";

const liveBoss = { id: "boss-live", name: "Blue Venom-Fanged Kasaka", max_hp: 2000, current_hp: 900, participants: 2, expires_at: "2099-01-01T00:00:00Z" };
const raider = (level: number) => {
  const state = createTrainingState();
  return { ...state, user: { ...state.user, id: "hunter-1", level } };
};
const status = (overrides = {}) => ({ boss: liveBoss, myDamage: 1100, claimable: [], damagePerXp: 5, maxSessionDamage: 2500, minLevel: 10, ...overrides });

beforeEach(() => {
  vi.clearAllMocks();
  spawnDailyBoss.mockResolvedValue(liveBoss);
  getRaidStatus.mockResolvedValue(status());
});
afterEach(() => cleanup());

describe("world boss raid", () => {
  it("opens today's raid and explains that saved workouts deal the damage", async () => {
    render(<BossEvent state={raider(12)} dispatch={vi.fn()} />);
    expect(await screen.findByText(/YOUR DAMAGE: 1,100/)).toBeInTheDocument();
    expect(spawnDailyBoss).toHaveBeenCalledOnce();
    expect(screen.getByText(/every workout you save strikes this boss/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /deal damage/i })).toBeNull();
    expect(screen.queryByText(/push-ups to deal damage/i)).toBeNull();
  });

  it("does not open a raid for hunters below level 10", async () => {
    render(<BossEvent state={raider(4)} dispatch={vi.fn()} />);
    expect(await screen.findByText(/REACH/)).toBeInTheDocument();
    expect(spawnDailyBoss).not.toHaveBeenCalled();
  });

  it("lets a supporting raider claim and shows the XP the server awarded", async () => {
    getRaidStatus.mockResolvedValue(status({ boss: null, myDamage: 0, claimable: [{ bossId: "boss-old", name: "Cerberus", xpReward: 2000, damageDealt: 400 }] }));
    awardRaidReward.mockResolvedValue({ xpEarned: 1999, alreadyClaimed: false, extraction_tokens: 3, chapter_newly_unlocked: false, chapters_unlocked: 2, newLevel: 12, newXp: 50, xpToNextLevel: 28000, totalXpEarned: 9000, availableStatPoints: 3 });
    const dispatch = vi.fn();
    const onRewardClaimed = vi.fn();
    render(<BossEvent state={raider(12)} dispatch={dispatch} onRewardClaimed={onRewardClaimed} />);
    fireEvent.click(await screen.findByRole("button", { name: /claim reward/i }));
    expect(await screen.findByText("+1,999 XP")).toBeInTheDocument();
    expect(awardRaidReward).toHaveBeenCalledWith("hunter-1", "boss-old");
    expect(onRewardClaimed).toHaveBeenCalledOnce();
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "SET_USER", payload: expect.objectContaining({ level: 12, currentXp: 50 }) }));
    expect(screen.queryByRole("button", { name: /claim reward/i })).toBeNull();
  });
});
