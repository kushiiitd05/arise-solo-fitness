"use client";

import React, { useState } from "react";
import { BookOpen, Crown, Dumbbell, Flame, Ghost, Lock, Shield, Trophy, Users, X, Zap } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { useGameDialog } from "./useGameDialog";
import { ProgressFill } from "@/components/system/ProgressFill";
import type { GameState } from "@/lib/gameReducer";
import { achievementStatuses, type AchievementCategory, type AchievementRarity } from "./AchievementHall.progress";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type Category = "ALL" | AchievementCategory;

const ICONS: Record<string, React.ElementType> = {
  a1: Dumbbell, a2: Flame, a3: Dumbbell, a4: Zap, a5: Crown, a6: Users, a7: Shield,
  a8: Crown, a9: Users, a10: Ghost, a11: Ghost, a12: BookOpen, a13: BookOpen,
};

const RARITY_STYLES: Record<AchievementRarity, { border: string; label: string; bar: string }> = {
  COMMON:    { border: "border-slate-500/40",   label: "text-slate-300",   bar: "#94a3b8" },
  UNCOMMON:  { border: "border-emerald-500/40", label: "text-emerald-300", bar: "#22c55e" },
  RARE:      { border: "border-cyan-500/50",    label: "text-cyan-300",    bar: "#06b6d4" },
  EPIC:      { border: "border-purple-500/60",  label: "text-purple-300",  bar: "#a855f7" },
  LEGENDARY: { border: "border-amber-500/70",   label: "text-amber-300",   bar: "#f59e0b" },
};

const TABS: Category[] = ["ALL", "FITNESS", "SOCIAL", "COLLECTION"];

export default function AchievementHall({ onClose, state }: { onClose: () => void; state: GameState }) {
  const [activeTab, setActiveTab] = useState<Category>("ALL");
  const dialogRef = useGameDialog(onClose);
  const achievements = achievementStatuses(state);
  const inTab = (tab: Category) => tab === "ALL" ? achievements : achievements.filter(a => a.category === tab);
  const completed = achievements.filter(a => a.completed).length;

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Achievement Hall" className="min-h-full bg-[#030308] font-exo p-4 sm:p-6 md:p-8">
      <div className="flex items-start justify-between gap-3 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-orbitron font-black text-white uppercase flex items-center gap-3">
            <Trophy size={26} className="text-amber-500 shrink-0" />
            Achievement Hall
          </h1>
          <p className="text-sm text-slate-300 mt-2">{completed} of {achievements.length} unlocked</p>
        </div>
        <button aria-label="Close achievement hall" onClick={onClose} className="shrink-0 w-11 h-11 flex items-center justify-center rounded border border-white/10 text-slate-300 hover:text-white">
          <X size={20} />
        </button>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {TABS.map(tab => (
          <button
            key={tab}
            aria-pressed={activeTab === tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "min-h-[44px] flex items-center gap-2 px-3 text-xs font-orbitron font-black tracking-wide uppercase rounded transition-colors",
              activeTab === tab ? "bg-purple-700 text-white" : "bg-white/[0.04] text-slate-300 hover:text-white border border-white/10",
            )}
          >
            {tab} <span className="text-[11px] opacity-80">{inTab(tab).length}</span>
          </button>
        ))}
      </div>

      <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {inTab(activeTab).map(achievement => {
          const style = RARITY_STYLES[achievement.rarity];
          const Icon = ICONS[achievement.id] ?? Trophy;
          return (
            <li key={achievement.id} className={cn("flex gap-4 p-4 rounded border bg-[#111923]", style.border)}>
              <div className={cn("shrink-0 w-12 h-12 rounded flex items-center justify-center border", style.border)}>
                {achievement.progress === null ? <Lock size={20} className="text-slate-400" aria-hidden /> : <Icon size={22} style={{ color: style.bar }} aria-hidden />}
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-sm font-orbitron font-black text-white uppercase">{achievement.name}</h2>
                <span className={cn("block text-[11px] mt-0.5", style.label)}>
                  {achievement.rarity} · {achievement.category}{achievement.completed ? " · COMPLETED" : ""}
                </span>
                <p className="text-xs text-slate-300 leading-relaxed my-2">{achievement.description}</p>
                {achievement.progress !== null && (
                  <div role="progressbar" aria-label={`${achievement.name} progress`} aria-valuenow={achievement.progress} aria-valuemin={0} aria-valuemax={100} className="h-1.5 bg-white/10 rounded-full overflow-hidden mb-1">
                    <ProgressFill percent={achievement.progress} className="rounded-full" style={{ background: style.bar }} />
                  </div>
                )}
                <span className="text-[11px] text-slate-400">{achievement.detail}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
