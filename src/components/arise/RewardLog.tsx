"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Lock, X } from "lucide-react";
import type { Chapter } from "@/lib/gameReducer";
import { chapterRanges, earnedCount, latestEarnedNumber, rangeIndexOf } from "@/lib/content/rewardProgress";
import type { ChapterLinks } from "@/lib/content/useChapterLinks";
import { ChapterRow, RewardProgress } from "./RewardLog.parts";
import { useGameDialog } from "./useGameDialog";

interface RewardLogProps {
  chapters: readonly Chapter[];
  links: ChapterLinks;
  planCleared: boolean;
  onSelect: (id: string) => void;
  onClose: () => void;
}

const control = "min-h-[44px] rounded-lg border border-white/15 px-3 flex items-center justify-center gap-2 text-xs font-bold text-slate-200 hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent";

/** One range of twenty at a time; locked chapters stay compact and inert. No idle motion. */
export default function RewardLog({ chapters, links, planCleared, onSelect, onClose }: RewardLogProps) {
  const ref = useGameDialog(onClose);
  const latest = latestEarnedNumber(chapters);
  const ranges = chapterRanges(chapters.length);
  const [page, setPage] = useState(() => rangeIndexOf(latest));
  const [jumps, setJumps] = useState(0);
  useEffect(() => {
    if (jumps) ref.current?.querySelector<HTMLElement>(`[data-chapter="${latest}"]`)?.focus();
  }, [jumps, latest, ref]);

  const range = ranges[page];
  const visible = chapters.slice(range.first - 1, range.last);
  const earned = visible.filter(chapter => chapter.unlocked);
  const locked = visible.filter(chapter => !chapter.unlocked);

  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label="Reward log" className="fixed inset-0 z-[200] overflow-y-auto bg-[#090e18]">
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-5 pb-12">
        <header className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-black text-white">Reward log</h2>
          <button type="button" aria-label="Close reward log" onClick={onClose} className="w-11 h-11 flex items-center justify-center text-slate-200"><X size={22} /></button>
        </header>
        <RewardProgress earned={earnedCount(chapters)} planCleared={planCleared} />
        {links.status === "error" && <p role="alert" className="text-xs text-amber-200">Reading links could not be loaded. Close and reopen the log to retry.</p>}
        <button type="button" disabled={!latest} onClick={() => { setPage(rangeIndexOf(latest)); setJumps(count => count + 1); }} className={`${control} w-full`}>
          Jump to latest{latest ? ` (chapter ${latest})` : ""}
        </button>
        <div role="group" aria-label="Chapter ranges" className="grid grid-cols-5 gap-2">
          {ranges.map((item, index) => {
            const count = earnedCount(chapters.slice(item.first - 1, item.last));
            return (
              <button key={item.first} type="button" aria-pressed={index === page} onClick={() => setPage(index)}
                aria-label={`Chapters ${item.first} to ${item.last}, ${count} of ${item.last - item.first + 1} earned`}
                className={`min-h-[44px] rounded-lg border text-[11px] font-bold tabular-nums ${index === page ? "border-[#8cd7ee] bg-[#8cd7ee]/15 text-white" : count ? "border-white/20 text-slate-200" : "border-white/10 text-slate-400"}`}>
                {item.first}–{item.last}
              </button>
            );
          })}
        </div>
        <nav aria-label="Range paging" className="flex items-center justify-between gap-2">
          <button type="button" aria-label="Previous range" disabled={page === 0} onClick={() => setPage(page - 1)} className={control}><ChevronLeft size={18} aria-hidden /></button>
          <p role="status" className="text-xs text-slate-300">Showing chapters {range.first} to {range.last}</p>
          <button type="button" aria-label="Next range" disabled={page === ranges.length - 1} onClick={() => setPage(page + 1)} className={control}><ChevronRight size={18} aria-hidden /></button>
        </nav>
        {earned.length > 0 ? (
          <ul aria-label="Earned chapters" className="space-y-2">
            {earned.map(chapter => (
              <li key={chapter.id}><ChapterRow chapter={chapter} onSelect={onSelect} missingSource={links.status === "ready" && !links.urlFor(chapter.id)} /></li>
            ))}
          </ul>
        ) : <p className="text-xs text-slate-400">Nothing earned in this range yet.</p>}
        {locked.length > 0 && (
          <ul aria-label="Locked chapters" className="grid grid-cols-5 gap-2">
            {locked.map(chapter => (
              <li key={chapter.id} className="h-9 rounded-md border border-white/5 flex items-center justify-center gap-1 text-[11px] text-slate-400 tabular-nums">
                <Lock size={10} aria-hidden /><span aria-hidden>{chapter.id}</span><span className="sr-only">Chapter {chapter.id}, locked</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
