"use client";

import { BookOpen } from "lucide-react";
import type { Chapter } from "@/lib/gameReducer";
import { earnedCount } from "@/lib/content/rewardProgress";
import { ChapterRow, RewardProgress } from "./RewardLog.parts";

const LATEST_SHOWN = 3;

interface ChapterLogProps {
  chapters: readonly Chapter[];
  planCleared: boolean;
  onSelect: (id: string) => void;
  onOpenLog: () => void;
}

/** Dashboard summary. The full 200-entry log opens on demand. */
export default function ChapterLog({ chapters, planCleared, onSelect, onOpenLog }: ChapterLogProps) {
  const latest = chapters.filter(chapter => chapter.unlocked).slice(-LATEST_SHOWN).reverse();
  return (
    <div className="space-y-4">
      <RewardProgress earned={earnedCount(chapters)} planCleared={planCleared} />
      <ul className="space-y-3" aria-label="Latest earned chapters">
        {latest.map(chapter => <li key={chapter.id}><ChapterRow chapter={chapter} onSelect={onSelect} /></li>)}
      </ul>
      <button type="button" onClick={onOpenLog} className="w-full min-h-[48px] rounded-xl border border-[#8cd7ee]/40 flex items-center justify-center gap-2 system-readout text-xs font-black uppercase tracking-widest text-[#8cd7ee] hover:bg-[#8cd7ee]/10 transition-colors">
        <BookOpen size={16} aria-hidden /> Open reward log
      </button>
    </div>
  );
}
