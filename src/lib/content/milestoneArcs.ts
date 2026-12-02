/**
 * "The Held Evening": an original storyline that opens one arc for every ten
 * chapter rewards already earned. Pure data and selectors. Nothing here asks for
 * training, grants a reward or saves state; an arc and its boss resolve from the
 * earned count alone.
 *
 * Selectors keep locked text out of what they return. The catalogue still ships
 * with the client, so this is spoiler protection rather than access control.
 */
import { ACT_ONE } from "./milestoneArcs.act1";
import { ACT_TWO } from "./milestoneArcs.act2";
import { ACT_THREE } from "./milestoneArcs.act3";
import type { MilestoneArc } from "./milestoneArcs.types";

export type { ArcBoss, BossEmblem, MilestoneArc } from "./milestoneArcs.types";

export const STORYLINE_TITLE = "The Held Evening";
export const MILESTONE_STEP = 10;

export const MILESTONE_ARCS: readonly MilestoneArc[] = Object.freeze(
  [...ACT_ONE, ...ACT_TWO, ...ACT_THREE].map((script, index) => Object.freeze({
    ...script,
    boss: Object.freeze({ ...script.boss }),
    number: index + 1,
    milestone: (index + 1) * MILESTONE_STEP,
  })),
);

export const FINAL_MILESTONE = MILESTONE_ARCS.length * MILESTONE_STEP;

export interface NextMilestone {
  readonly number: number;
  readonly milestone: number;
  /** Chapter rewards still to be earned before the arc opens. */
  readonly remaining: number;
}

export type ArcView =
  | { readonly status: "unlocked"; readonly arc: MilestoneArc }
  | ({ readonly status: "locked" } & NextMilestone);

export interface StorylineProgress {
  readonly earned: number;
  readonly unlockedCount: number;
  readonly total: number;
  readonly finalMilestone: number;
  readonly complete: boolean;
  readonly next: NextMilestone | null;
}

/** Anything that is not a finite positive count means nothing has been earned. */
const wholeRewards = (earned: number) => Number.isFinite(earned) ? Math.max(0, Math.floor(earned)) : 0;

const sealed = ({ number, milestone }: MilestoneArc, earned: number): NextMilestone =>
  Object.freeze({ number, milestone, remaining: milestone - earned });

export function unlockedArcs(earnedCount: number): readonly MilestoneArc[] {
  const earned = wholeRewards(earnedCount);
  return MILESTONE_ARCS.filter(arc => arc.milestone <= earned);
}

export function nextMilestone(earnedCount: number): NextMilestone | null {
  const earned = wholeRewards(earnedCount);
  const arc = MILESTONE_ARCS.find(entry => entry.milestone > earned);
  return arc ? sealed(arc, earned) : null;
}

export function arcViews(earnedCount: number): readonly ArcView[] {
  const earned = wholeRewards(earnedCount);
  return MILESTONE_ARCS.map((arc): ArcView => arc.milestone <= earned
    ? Object.freeze({ status: "unlocked", arc })
    : Object.freeze({ status: "locked", ...sealed(arc, earned) }));
}

export function storylineProgress(earnedCount: number): StorylineProgress {
  const earned = wholeRewards(earnedCount);
  const next = nextMilestone(earned);
  return Object.freeze({
    earned, unlockedCount: unlockedArcs(earned).length, total: MILESTONE_ARCS.length,
    finalMilestone: FINAL_MILESTONE, complete: next === null, next,
  });
}
