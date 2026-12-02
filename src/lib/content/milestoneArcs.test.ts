import { describe, expect, it } from "vitest";
import {
  arcViews,
  MILESTONE_ARCS,
  MILESTONE_STEP,
  nextMilestone,
  storylineProgress,
  unlockedArcs,
  type MilestoneArc,
} from "./milestoneArcs";

const textOf = (arc: MilestoneArc): string[] => [
  arc.title, arc.story, arc.boss.name, arc.boss.title, arc.boss.description, arc.shadowLore, arc.epilogue,
];
const everyLine = MILESTONE_ARCS.flatMap(textOf);
const wordCount = (text: string) => text.trim().split(/\s+/).length;
const unique = (values: readonly string[]) => new Set(values.map(value => value.toLowerCase())).size === values.length;

const BANNED_NAMES = [
  "solo leveling", "jinwoo", "jin-woo", "sung", "jinah", "igris", "beru", "kamish", "ant king", "monarch", "monarchs",
  "jeju", "cartenon", "ashborn", "antares", "baran", "kargalgan", "bellion", "greed", "hae-in", "gun-hee", "jinho",
  "thomas andre", "double dungeon", "shadow army", "shadow soldier", "extraction", "arise", "hunter", "dungeon", "gate",
  "player", "system",
];
const PRESSURE_PHRASES = [
  "lazy", "weak", "pathetic", "shame", "excuse", "excuses", "no pain", "through the pain", "harder", "one more rep",
  "skip rest", "never rest", "train more", "exercise more", "failure",
];
const containsPhrase = (text: string, phrase: string) => new RegExp(`\\b${phrase}\\b`, "i").test(text);

describe("milestone arc catalogue", () => {
  it("holds twenty arcs at every tenth chapter reward from 10 to 200", () => {
    expect(MILESTONE_STEP).toBe(10);
    expect(MILESTONE_ARCS).toHaveLength(20);
    expect(MILESTONE_ARCS.map(arc => arc.milestone)).toEqual(Array.from({ length: 20 }, (_, index) => (index + 1) * 10));
    expect(MILESTONE_ARCS.map(arc => arc.number)).toEqual(Array.from({ length: 20 }, (_, index) => index + 1));
  });

  it("gives every arc a unique id, title and boss", () => {
    expect(unique(MILESTONE_ARCS.map(arc => arc.id))).toBe(true);
    expect(unique(MILESTONE_ARCS.map(arc => arc.title))).toBe(true);
    expect(unique(MILESTONE_ARCS.map(arc => arc.boss.name))).toBe(true);
    expect(unique(MILESTONE_ARCS.map(arc => arc.boss.title))).toBe(true);
    expect(unique(MILESTONE_ARCS.map(arc => arc.boss.tint))).toBe(true);
  });

  it.each(MILESTONE_ARCS.map(arc => [arc.number, arc] as const))("arc %i is complete and within length", (_, arc) => {
    expect(wordCount(arc.story)).toBeGreaterThanOrEqual(60);
    expect(wordCount(arc.story)).toBeLessThanOrEqual(120);
    for (const line of textOf(arc)) expect(line.trim()).not.toBe("");
    for (const line of [arc.boss.description, arc.shadowLore, arc.epilogue]) expect(line).not.toContain("\n");
    expect(arc.boss.tint).toMatch(/^#[0-9a-f]{6}$/);
  });

  it.each(BANNED_NAMES)("never uses the borrowed name or term %s", phrase => {
    expect(everyLine.filter(line => containsPhrase(line, phrase))).toEqual([]);
  });

  it.each(PRESSURE_PHRASES)("never pressures or shames with %s", phrase => {
    expect(everyLine.filter(line => containsPhrase(line, phrase))).toEqual([]);
  });

  it("is frozen so callers cannot rewrite the story", () => {
    expect(Object.isFrozen(MILESTONE_ARCS)).toBe(true);
    expect(MILESTONE_ARCS.every(arc => Object.isFrozen(arc) && Object.isFrozen(arc.boss))).toBe(true);
  });
});

describe("unlocking from earned chapter rewards", () => {
  it.each([[0, 0], [9, 0], [10, 1], [19, 1], [20, 2], [199, 19], [200, 20], [5000, 20]])(
    "%i rewards unlock %i arcs", (earned, count) => {
      expect(unlockedArcs(earned)).toEqual(MILESTONE_ARCS.slice(0, count));
    });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -30])("treats %s as nothing earned", earned => {
    expect(unlockedArcs(earned)).toEqual([]);
    expect(nextMilestone(earned)).toEqual({ number: 1, milestone: 10, remaining: 10 });
  });

  it("does not round a partial reward up to a milestone", () => {
    expect(unlockedArcs(9.9)).toEqual([]);
    expect(nextMilestone(9.9)).toEqual({ number: 1, milestone: 10, remaining: 1 });
  });

  it.each([[0, 1, 10, 10], [7, 1, 10, 3], [10, 2, 20, 10], [105, 11, 110, 5], [199, 20, 200, 1]])(
    "after %i rewards the next arc is %i at %i, %i away", (earned, number, milestone, remaining) => {
      expect(nextMilestone(earned)).toEqual({ number, milestone, remaining });
    });

  it.each([200, 201, 9999])("has no next milestone at %i rewards", earned => {
    expect(nextMilestone(earned)).toBeNull();
  });
});

describe("locked arcs", () => {
  it.each([0, 15, 100, 199])("reveal no story text at %i rewards", earned => {
    const views = arcViews(earned);
    const locked = views.filter(view => view.status === "locked");
    expect(views).toHaveLength(20);
    expect(locked).toHaveLength(20 - Math.floor(earned / 10));
    for (const view of locked) expect(Object.keys(view).sort()).toEqual(["milestone", "number", "remaining", "status"]);
    const serialised = JSON.stringify(locked);
    for (const line of everyLine) expect(serialised).not.toContain(line);
  });

  it("carry the full arc once the milestone is reached", () => {
    const [first, second] = arcViews(10);
    expect(first).toEqual({ status: "unlocked", arc: MILESTONE_ARCS[0] });
    expect(second).toEqual({ status: "locked", number: 2, milestone: 20, remaining: 10 });
  });
});

describe("storyline progress", () => {
  it("summarises the position in the story", () => {
    expect(storylineProgress(25)).toEqual({
      earned: 25, unlockedCount: 2, total: 20, finalMilestone: 200, complete: false,
      next: { number: 3, milestone: 30, remaining: 5 },
    });
  });

  it("ends at 200 and keeps the earned count", () => {
    expect(storylineProgress(240)).toEqual({
      earned: 240, unlockedCount: 20, total: 20, finalMilestone: 200, complete: true, next: null,
    });
  });
});
