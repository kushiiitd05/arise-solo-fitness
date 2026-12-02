"use client";

import { Bell, Plus } from "lucide-react";
import { availableMana, xpForLevel, type GameState } from "@/lib/gameReducer";
import { nextRankInfo, type HunterRank } from "@/lib/game/xpEngine";
import { ProgressFill } from "@/components/system/ProgressFill";

interface HeaderProps {
  state: GameState;
  rankColor: string;
  demoMode: boolean;
  onProfile: () => void;
  onQuests: () => void;
  onArise: () => void;
}

export default function DashboardHeader({ state, rankColor, demoMode, onProfile, onQuests, onArise }: HeaderProps) {
  const { user, stats } = state;
  const rank = user.rank || "E";
  const xpPercent = (user.currentXp / xpForLevel(user.level)) * 100;
  const nextInfo = nextRankInfo(rank as HunterRank);
  const totalXp = stats?.totalXpEarned ?? 0;
  const staminaMax = (stats?.vitality ?? 10) * 10;
  const resources = [
    { label: "STAMINA", value: `${staminaMax}/${staminaMax}`, color: "text-[#22C55E]" },
    { label: "MANA", value: availableMana(state).toLocaleString(), color: "text-[#b6a2f5]" },
  ];

  return (
    <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 sm:gap-x-6 gap-y-2 px-4 sm:px-8 lg:px-10 py-3 lg:py-4 border-b border-white/5 bg-[#030308]">
      <button type="button" aria-label="Open hunter profile" onClick={onProfile} className="relative col-start-1 row-start-1 lg:row-span-2">
        <span className="block overflow-hidden rounded-xl bg-[#080514] w-[52px] h-[52px] lg:w-[72px] lg:h-[72px]" style={{ border: `2px solid ${rankColor}80` }}>
          <span className="hunter-avatar block" role="img" aria-label="Jinwoo hunter portrait" />
        </span>
        <span className="absolute -bottom-1 -right-1 system-readout text-[11px] px-1.5 rounded font-black text-[#030308]" style={{ background: rankColor }}>{rank}</span>
      </button>

      <div className="col-start-2 row-start-1 min-w-0">
        <h1 className="text-lg sm:text-2xl font-black text-[#E2E8F0] tracking-tight truncate">{user.username}</h1>
        <div className="flex items-center gap-3 system-readout text-[11px] font-black">
          <span className="text-[#c4b5fd]">LVL {user.level}</span>
          <span className="hidden sm:inline text-[#34d399]">{demoMode ? "LOCAL DEMO" : "ONLINE"}</span>
        </div>
      </div>

      <div className="col-start-3 row-start-1 lg:row-span-2 flex items-center gap-2 sm:gap-4">
        <div className="hidden xl:flex items-center gap-10 mr-8">
          {resources.map(resource => (
            <div key={resource.label}>
              <div className="system-readout text-[11px] text-[#94A3B8] mb-1 font-black">{resource.label}</div>
              <div className={`system-readout text-[13px] font-black ${resource.color}`}>{resource.value}</div>
            </div>
          ))}
        </div>
        <button aria-label="Open daily quests" onClick={onQuests} className="relative w-11 h-11 lg:w-14 lg:h-14 flex items-center justify-center bg-[#080514] border border-white/10 rounded-xl hover:border-[#8cd7ee]/60 active:scale-95 transition-transform">
          <Bell size={20} className="text-[#E2E8F0]" />
          <span aria-hidden className="absolute top-2.5 right-2.5 w-2 h-2 bg-[#EF4444] rounded-full" />
        </button>
        <button onClick={onArise} className="h-11 lg:h-14 px-3 sm:px-6 text-[#030308] bg-[#8cd7ee] font-orbitron font-black text-[11px] tracking-[0.15em] rounded-xl hover:scale-105 active:scale-95 transition-transform flex items-center gap-2">
          <Plus size={16} strokeWidth={4} />
          ARISE
        </button>
      </div>

      <div className="col-span-3 row-start-2 lg:col-span-1 lg:col-start-2 min-w-0 space-y-1">
        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 max-w-[300px] rounded-full overflow-hidden bg-white/[0.06]">
            <ProgressFill percent={xpPercent} className="xp-bar-gradient" duration={1} />
          </div>
          <span className="system-readout text-[11px] text-[#8cd7ee] font-black whitespace-nowrap">{Math.floor(xpPercent)}% XP</span>
        </div>
        {nextInfo.nextRank ? (
          <div className="flex items-center gap-3 system-readout text-[11px] font-black">
            <span className="text-slate-300 whitespace-nowrap">RANK {rank} → {nextInfo.nextRank}</span>
            <div className="h-1.5 flex-1 max-w-32 bg-white/[0.06] rounded-full overflow-hidden">
              <ProgressFill percent={(totalXp / nextInfo.xpThreshold) * 100} style={{ background: "#F59E0B" }} />
            </div>
            <span className="text-[#F59E0B] tabular-nums whitespace-nowrap">{totalXp.toLocaleString()}/{nextInfo.xpThreshold.toLocaleString()}</span>
          </div>
        ) : (
          <div className="system-readout text-[11px] text-[#F59E0B] font-black">MAX RANK</div>
        )}
      </div>
    </header>
  );
}
