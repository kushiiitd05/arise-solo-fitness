// @vitest-environment jsdom
import { StrictMode, type ComponentProps } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EncounterStage, { MAX_DAMAGE_NUMBERS, STRIKE_MS } from "./EncounterStage";

const fx = vi.hoisted(() => ({ hit: vi.fn(), finisher: vi.fn(), reduced: false }));
vi.mock("@/lib/audio", () => ({ systemAudio: { playHit: fx.hit, playFinisher: fx.finisher } }));
vi.mock("framer-motion", () => ({ useReducedMotion: () => fx.reduced }));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); fx.reduced = false; });

type Props = ComponentProps<typeof EncounterStage>;
const base: Props = { exerciseId: "pushup", unit: "REPS", units: 0, target: 10, hunterArt: "/art/jinwoo-portrait.webp", ended: false, save: "idle" };
function mount(changes: Partial<Props> = {}) {
  const view = render(<StrictMode><EncounterStage {...base} {...changes} /></StrictMode>);
  let props = { ...base, ...changes };
  return {
    view,
    update(next: Partial<Props>, after = STRIKE_MS + 10) {
      act(() => { vi.advanceTimersByTime(after); });
      props = { ...props, ...next };
      view.rerender(<StrictMode><EncounterStage {...props} /></StrictMode>);
    },
    numbers: () => Array.from(view.container.querySelectorAll("[data-damage]")).map(node => node.textContent),
  };
}
const hp = () => Number(screen.getByRole("progressbar", { name: "Gate Warden HP" }).getAttribute("aria-valuenow"));
const announced = () => screen.getByTestId("encounter-announcement").textContent;

describe("encounter stage", () => {
  it("starts at full HP and silent", () => {
    const stage = mount();
    expect(hp()).toBe(1000);
    expect(stage.numbers()).toEqual([]);
    expect(announced()).toBe("");
    expect(fx.hit).not.toHaveBeenCalled();
  });

  it("turns one logged rep into one strike, one number and one hit sound", () => {
    const stage = mount();
    stage.update({ units: 1 });
    expect(hp()).toBe(900);
    expect(stage.numbers()).toEqual(["-100"]);
    expect(fx.hit).toHaveBeenCalledOnce();
    expect(stage.view.container.querySelector("[data-strike]")).toHaveAttribute("data-strike", "1");
    expect(announced()).toBe("");
  });

  it("coalesces a burst of reps into the strike already playing", () => {
    const stage = mount();
    stage.update({ units: 1 });
    stage.update({ units: 2 }, 50);
    stage.update({ units: 3 }, 50);
    expect(hp()).toBe(700);
    expect(stage.numbers()).toEqual(["-300"]);
    expect(fx.hit).toHaveBeenCalledOnce();
  });

  it(`never shows more than ${MAX_DAMAGE_NUMBERS} damage numbers and clears them afterwards`, () => {
    const stage = mount();
    for (let units = 1; units <= 6; units++) stage.update({ units }, STRIKE_MS + 1);
    expect(stage.numbers().length).toBeLessThanOrEqual(MAX_DAMAGE_NUMBERS);
    expect(stage.numbers().length).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(stage.numbers()).toEqual([]);
    expect(hp()).toBe(400);
  });

  it("announces milestones and plays the finisher beat once, even after the set closes", () => {
    const stage = mount({ target: 2 });
    stage.update({ units: 1 });
    expect(announced()).toMatch(/open to a finisher/i);
    stage.update({ units: 2 });
    expect(announced()).toMatch(/defeated/i);
    expect(screen.getByText("FINISHER")).toBeInTheDocument();
    stage.update({ ended: true, save: "saving" });
    stage.update({ save: "saved" });
    expect(fx.finisher).toHaveBeenCalledOnce();
    expect(fx.hit).toHaveBeenCalledOnce();
    expect(screen.getByText(/Gate Warden defeated · saved/i)).toBeVisible();
  });

  it("shows an early end honestly without asking for more", () => {
    const stage = mount();
    stage.update({ units: 3 });
    stage.update({ ended: true, save: "saved" });
    expect(hp()).toBe(700);
    expect(screen.getByText(/set ended at 3 of 10 reps/i)).toBeVisible();
    expect(stage.view.container.textContent).not.toMatch(/remaining|keep going|more reps|FINISHER/i);
  });

  it("shows a failed save as unsaved with no loot", () => {
    const stage = mount({ target: 1 });
    stage.update({ units: 1 });
    stage.update({ ended: true, save: "failed" });
    expect(screen.getByText(/not saved\. no xp or loot/i)).toBeVisible();
    expect(stage.view.container.textContent).not.toMatch(/· saved/i);
  });

  it("keeps only HP and damage numbers when motion is reduced", () => {
    fx.reduced = true;
    const stage = mount({ target: 1 });
    stage.update({ units: 1 });
    expect(hp()).toBe(0);
    expect(stage.numbers()).toEqual(["-100"]);
    expect(stage.view.container.querySelector("[data-sprite]")).toBeNull();
    expect(screen.queryByText("FINISHER")).not.toBeInTheDocument();
  });

  it("does not replay strikes for work it was mounted with", () => {
    const stage = mount({ units: 4 });
    expect(stage.numbers()).toEqual([]);
    expect(fx.hit).not.toHaveBeenCalled();
  });

  it("labels a held set in seconds", () => {
    const stage = mount({ exerciseId: "plank", unit: "SECONDS", target: 30 });
    stage.update({ units: 7 });
    stage.update({ ended: true });
    expect(screen.getByText(/set ended at 7 of 30 seconds/i)).toBeVisible();
  });
});
