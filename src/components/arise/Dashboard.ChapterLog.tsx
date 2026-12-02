"use client";

import { Check, Lock, Sparkles } from "lucide-react";
import type { Chapter } from "@/lib/gameReducer";
import { chapterStatus } from "@/lib/content/readingLog";

export default function ChapterLog({ chapters, onSelect }: { chapters: readonly Chapter[]; onSelect: (id: string) => void }) {
  return (
    <ul className="space-y-3">
      {chapters.slice(0, 5).map(chapter => {
        const status = chapterStatus(chapter);
        const Icon = !chapter.unlocked ? Lock : chapter.readAt ? Check : Sparkles;
        return (
          <li key={chapter.id}>
            <button
              type="button"
              disabled={!chapter.unlocked}
              aria-label={`${chapter.title}: ${status.toLowerCase()}`}
              onClick={() => onSelect(chapter.id)}
              className="w-full min-h-[64px] p-4 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors border-white/10 bg-white/[0.03] enabled:hover:bg-white/[0.07] disabled:border-white/5 disabled:bg-transparent"
            >
              <span className="flex items-center gap-4 min-w-0">
                <span className="shrink-0 w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-xs font-black text-slate-300 border border-white/10">{chapter.id}</span>
                <span className="min-w-0">
                  <span className={`block system-readout text-xs font-black ${chapter.unlocked ? "text-white" : "text-slate-400"}`}>{chapter.title}</span>
                  <span className="block system-readout text-[11px] text-slate-400 mt-1">{status}</span>
                </span>
              </span>
              <Icon size={16} aria-hidden className={`shrink-0 ${chapter.unlocked ? "text-[#8cd7ee]" : "text-slate-500"}`} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
