import type { Chapter } from "@/lib/gameReducer";
import { STORY_CHAPTER_COUNT } from "./storyCatalogue";

export const RANGE_SIZE = 20;

export interface ChapterRange { readonly first: number; readonly last: number }

/** Earned rewards equal unlocked chapters. */
export function earnedCount(chapters: readonly Chapter[]): number {
  return chapters.filter(chapter => chapter.unlocked).length;
}

/** Unlock exactly chapters 1..count. Opened and read marks are untouched. */
export function unlockedChapters(chapters: readonly Chapter[], count: number): Chapter[] {
  const bounded = Number.isFinite(count) ? Math.min(chapters.length, Math.max(0, Math.floor(count))) : 0;
  return chapters.map((chapter, index) => ({ ...chapter, unlocked: index < bounded }));
}

/** Zero when nothing is earned. */
export function latestEarnedNumber(chapters: readonly Chapter[]): number {
  return chapters.reduce((latest, chapter, index) => chapter.unlocked ? index + 1 : latest, 0);
}

export function chapterRanges(total: number): ChapterRange[] {
  return Array.from({ length: Math.ceil(total / RANGE_SIZE) }, (_, index) => ({
    first: index * RANGE_SIZE + 1,
    last: Math.min(total, (index + 1) * RANGE_SIZE),
  }));
}

export function rangeIndexOf(chapterNumber: number): number {
  const bounded = Math.min(STORY_CHAPTER_COUNT, Math.max(1, chapterNumber));
  return Math.floor((bounded - 1) / RANGE_SIZE);
}

/** Rewards come only from the planned day or a raid claim, never from extra work. */
export function nextUnlockHint(earned: number, planCleared: boolean): string {
  if (earned >= STORY_CHAPTER_COUNT) return `All ${STORY_CHAPTER_COUNT} chapters earned.`;
  const next = earned + 1;
  return planCleared
    ? `Today's plan is cleared. Chapter ${next} comes from your next daily plan or a boss raid claim.`
    : `Next: chapter ${next}. Clear today's daily plan, or claim a defeated boss raid.`;
}
