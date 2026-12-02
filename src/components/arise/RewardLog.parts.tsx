"use client";

import { Check, Sparkles } from "lucide-react";
import type { Chapter } from "@/lib/gameReducer";
import { chapterStatus } from "@/lib/content/readingLog";
import { nextUnlockHint } from "@/lib/content/rewardProgress";
import { STORY_CHAPTER_COUNT, rewardChapter } from "@/lib/content/storyCatalogue";

export function RewardProgress({ earned, planCleared }: { earned: number; planCleared: boolean }) {
  return (
    <div className="space-y-2">
      <p className="flex items-baseline justify-between gap-3 system-readout text-[11px] text-slate-300 tracking-widest uppercase">
        <span>Chapters earned</span><strong className="text-lg text-white tabular-nums">{`${earned} / ${STORY_CHAPTER_COUNT}`}</strong>
      </p>
      <div role="progressbar" aria-label="Story chapters earned" aria-valuemin={0} aria-valuemax={STORY_CHAPTER_COUNT} aria-valuenow={earned} className="h-1.5 rounded-full overflow-hidden bg-white/10">
        <div className="h-full bg-[#8cd7ee]" style={{ width: `${(earned / STORY_CHAPTER_COUNT) * 100}%` }} />
      </div>
      <p className="text-xs leading-relaxed text-slate-300">{nextUnlockHint(earned, planCleared)}</p>
    </div>
  );
}

/** One earned chapter. `missingSource` is stated only when links are known. */
export function ChapterRow({ chapter, missingSource = false, onSelect }: { chapter: Chapter; missingSource?: boolean; onSelect: (id: string) => void }) {
  const status = chapterStatus(chapter);
  const featured = Boolean(rewardChapter(chapter.id)?.note);
  const name = featured ? `Chapter ${chapter.id}, ${chapter.title}` : `Chapter ${chapter.id}`;
  const Icon = chapter.readAt ? Check : Sparkles;
  return (
    <button
      type="button"
      data-chapter={chapter.id}
      aria-label={`${name}: ${status.toLowerCase()}${missingSource ? ", no source linked" : ""}`}
      onClick={() => onSelect(chapter.id)}
      className="w-full min-h-[60px] p-3 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] flex items-center justify-between gap-3 text-left transition-colors"
    >
      <span className="flex items-center gap-3 min-w-0">
        <span className="shrink-0 w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-xs font-black text-slate-300 border border-white/10 tabular-nums">{chapter.id}</span>
        <span className="min-w-0">
          <span className="block system-readout text-xs font-black text-white">{chapter.title}</span>
          <span className="block system-readout text-[11px] text-slate-400 mt-1">{status}{missingSource ? " · No source linked" : ""}</span>
        </span>
      </span>
      <Icon size={16} aria-hidden className="shrink-0 text-[#8cd7ee]" />
    </button>
  );
}
