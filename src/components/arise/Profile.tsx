"use client";
import React from "react";
import { motion } from "framer-motion";
import { COLORS, RANK_COLORS, JOB_CLASS_ICONS, JOB_CLASS_COLORS } from "@/lib/constants";
import { GameState } from "@/lib/gameReducer";
import { nextRankInfo } from "@/lib/game/xpEngine";
import type { HunterRank } from "@/lib/game/xpEngine";
import { X, Sword, Zap, Eye, Brain, Activity, Target } from "lucide-react";
import { useGameDialog } from "./useGameDialog";
import { ProgressFill } from "@/components/system/ProgressFill";
const STAT_INFO: Record<string, { icon: any; color: string }> = {
  strength: { icon: Sword, color: "#EF4444" },
  vitality: { icon: Activity, color: "#10B981" },
  agility: { icon: Zap, color: "#F59E0B" },
  intelligence: { icon: Brain, color: "#A855F7" },
  perception: { icon: Eye, color: "#06B6D4" },
  sense: { icon: Target, color: "#06B6D4" }
};

interface ProfileProps {
  state: GameState;
  onClose: () => void;
  onTrialStart: () => void;
}

export default function Profile({ state, onClose, onTrialStart }: ProfileProps) {
  const user = state.user as any;
  const rankColor = RANK_COLORS[(user as any).rank as keyof typeof RANK_COLORS] || COLORS.cyan;
  const jobColor = JOB_CLASS_COLORS[user.jobClass as keyof typeof JOB_CLASS_COLORS] || COLORS.cyan;
  const jobIcon = JOB_CLASS_ICONS[user.jobClass as keyof typeof JOB_CLASS_ICONS] || "⚡";

  const stats = [
    { key: "strength", label: "STRENGTH", value: (user as any).stats?.strength || 10 },
    { key: "vitality", label: "VITALITY", value: (user as any).stats?.vitality || 10 },
    { key: "agility", label: "AGILITY", value: (user as any).stats?.agility || 10 },
    { key: "intelligence", label: "INTELLIGENCE", value: (user as any).stats?.intelligence || 10 },
    { key: "perception", label: "PERCEPTION", value: (user as any).stats?.perception || 10 },
    { key: "sense", label: "SENSE", value: (user as any).stats?.sense || 10 },
  ];
  const maxStat = 100;
  const dialogRef = useGameDialog(onClose);
  // Spent mana is a cost counter, not an attribute, so it adds no combat power.
  const combatPower = user.level * 100 + Object.entries(user.stats || {}).reduce(
    (total, [key, value]) => total + (key !== "manaSpent" && typeof value === "number" ? value * 10 : 0), 0);

  return (
    <motion.div
      ref={dialogRef}
      role="dialog" aria-modal="true" aria-label="Player profile"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-6 bg-black/95"
    >
      <motion.div
        initial={{ scale: 0.98, y: 24, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }}
        className="w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] system-panel overflow-hidden flex flex-col font-exo"
      >
        {/* The header stays outside the scroll region so Close is always reachable. */}
        <div className="shrink-0 p-4 sm:px-8 border-b border-white/10 flex items-center justify-between gap-3">
          <h2 className="min-w-0 font-title font-black text-xl sm:text-3xl text-[#E2E8F0] uppercase">Player profile</h2>
          <button aria-label="Close profile" onClick={onClose} className="shrink-0 w-11 h-11 bg-white/5 border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center">
             <X size={22} />
          </button>
        </div>

        <div data-profile-scroll className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-8 custom-scrollbar space-y-6">
           <div className="p-5 sm:p-6 bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row items-center gap-8">
              <div className="relative shrink-0">
                <div aria-hidden className="w-24 h-24 border border-white/15 bg-white/[0.04] flex items-center justify-center text-5xl">
                  {jobIcon}
                </div>
                <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 text-[11px] font-black font-title whitespace-nowrap text-black"
                  style={{ background: rankColor }}>
                  RANK {user.rank?.toUpperCase()}
                </div>
              </div>

              <div className="text-center sm:text-left min-w-0 flex-1">
                <h3 className="font-title font-black text-2xl sm:text-3xl text-[#E2E8F0] uppercase mb-3 break-words">{user.username}</h3>
                <div className="flex flex-wrap justify-center sm:justify-start gap-x-6 gap-y-2 text-xs font-system uppercase">
                   <span style={{ color: jobColor }}>{user.jobClass} CLASS</span>
                   <span className="text-slate-300">LEVEL {user.level}</span>
                </div>
              </div>
           </div>

           <div className="p-5 sm:p-6 bg-black/60 border border-white/10">
              <div className="flex flex-wrap justify-between items-end gap-2 text-xs font-system uppercase mb-3">
                <span className="text-[#06B6D4]">Level progress</span>
                <span className="text-slate-300">{user.currentXp?.toLocaleString()} / {user.xpToNextLevel?.toLocaleString()} XP</span>
              </div>
              <div className="h-3 bg-white/5 overflow-hidden border border-white/5">
                <ProgressFill percent={((user.currentXp || 0) / (user.xpToNextLevel || 1)) * 100} style={{ background: "#8cd7ee" }} />
              </div>
           </div>

           {/* RANK_PROGRESSION — dual-gate progress block */}
           {(() => {
             const nextInfo = nextRankInfo(user.rank as HunterRank);
             const totalXp = user.stats?.totalXpEarned ?? 0;
             const xpPct = Math.min(100, (totalXp / nextInfo.xpThreshold) * 100);
             const levelPct = Math.min(100, (user.level / nextInfo.levelThreshold) * 100);
             return (
               <div className="p-5 sm:p-6 bg-black/60 border border-white/10">
                 <div className="flex flex-wrap justify-between items-end gap-2 text-xs font-system uppercase mb-4">
                   <span style={{ color: rankColor }}>Rank progression</span>
                   <span className="text-slate-300">Rank {user.rank}</span>
                 </div>

                 {nextInfo.nextRank ? (
                   <>
                     {/* XP gate */}
                     <div className="mb-6">
                       <div className="flex flex-wrap justify-between gap-2 text-[11px] font-system text-slate-300 mb-2 uppercase">
                         <span>XP</span>
                         <span>{totalXp.toLocaleString()} / {nextInfo.xpThreshold.toLocaleString()}</span>
                       </div>
                       <div className="h-3 bg-white/5 corner-cut overflow-hidden border border-white/5">
                         <ProgressFill percent={xpPct} style={{ background: `linear-gradient(90deg, ${rankColor}, #7C3AED)` }} />
                       </div>
                     </div>

                     {/* Level gate */}
                     <div>
                       <div className="flex flex-wrap justify-between gap-2 text-[11px] font-system text-slate-300 mb-2 uppercase">
                         <span>LEVEL</span>
                         <span>{user.level} / {nextInfo.levelThreshold}</span>
                       </div>
                       <div className="h-3 bg-white/5 corner-cut overflow-hidden border border-white/5">
                         <ProgressFill percent={levelPct} style={{ background: "linear-gradient(90deg, #06B6D4, #7C3AED)" }} />
                       </div>
                     </div>

                     <div className="text-[11px] font-system text-slate-300 mt-4 uppercase">
                       Next rank: <span style={{ color: rankColor }}>{nextInfo.nextRank}</span>
                     </div>

                     {/* TRIAL ELIGIBILITY + INITIATE BUTTON */}
                     {(() => {
                       const totalXp = user.stats?.totalXpEarned ?? 0;
                       const gatesMet = nextInfo.nextRank !== null
                         && user.level >= nextInfo.levelThreshold
                         && totalXp >= nextInfo.xpThreshold;

                       const cooldownMs = 24 * 60 * 60 * 1000;
                       const lastFailed = user.stats?.trialLastFailedAt ?? null;
                       const cooldownActive = lastFailed
                         ? Date.now() - new Date(lastFailed).getTime() < cooldownMs
                         : false;

                       if (cooldownActive && lastFailed) {
                         const msRemaining = new Date(lastFailed).getTime() + cooldownMs - Date.now();
                         const hh = String(Math.floor(msRemaining / 3600000)).padStart(2, "0");
                         const mm = String(Math.floor((msRemaining % 3600000) / 60000)).padStart(2, "0");
                         const ss = String(Math.floor((msRemaining % 60000) / 1000)).padStart(2, "0");
                         return (
                           <div className="mt-6 flex items-center gap-3 p-3 border border-[#DC2626]/30 corner-cut">
                             <span className="font-mono text-[12px] text-[#EF4444] uppercase tracking-widest">
                               TRIAL LOCKED — {hh}:{mm}:{ss} remaining
                             </span>
                           </div>
                         );
                       }

                       return (
                         <div className="mt-6 flex flex-col gap-2">
                           <button
                             onClick={() => { if (gatesMet) { onTrialStart(); onClose(); } }}
                             disabled={!gatesMet}
                             className="min-h-[44px] w-full border font-orbitron text-[12px] font-black tracking-[0.25em] uppercase transition-all"
                             style={{
                               borderColor: gatesMet ? "#D97706" : "rgba(217,119,6,0.4)",
                               color: gatesMet ? "#F59E0B" : "#b45309",
                               cursor: gatesMet ? "pointer" : "not-allowed",
                             }}
                           >
                             INITIATE RANK TRIAL
                           </button>
                           <p className="text-[12px] text-[#94A3B8]">
                             {gatesMet
                               ? "Complete 2\u00d7 daily rep targets across all 3 exercises to advance."
                               : `Reach Level ${nextInfo.levelThreshold} and ${nextInfo.xpThreshold.toLocaleString()} rank XP to unlock trial.`
                             }
                           </p>
                         </div>
                       );
                     })()}
                   </>
                 ) : (
                   <div
                     className="text-[12px] font-system font-black tracking-[0.4em] uppercase"
                     style={{ color: rankColor }}
                   >
                     MAX RANK ACHIEVED
                   </div>
                 )}
               </div>
             );
           })()}

           <div className="space-y-5">
              <h4 className="text-xs font-system text-slate-300 uppercase">Core stats</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-5">
                {stats.map((stat) => {
                  const info = STAT_INFO[stat.key];
                  const Icon = info.icon;
                  return (
                    <div key={stat.key}>
                      <div className="flex justify-between items-center gap-3 mb-2">
                        <div className="flex items-center gap-3 min-w-0">
                           <Icon size={14} className="shrink-0 text-slate-300" aria-hidden />
                           <span className="text-xs font-system text-slate-300 uppercase">{stat.label}</span>
                        </div>
                        <span className="text-lg font-orbitron font-black text-white">{stat.value}</span>
                      </div>
                      <div className="h-1.5 bg-white/5 overflow-hidden">
                        <ProgressFill percent={(stat.value / maxStat) * 100} style={{ backgroundColor: info.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
           </div>

           <div className="p-5 sm:p-6 border border-[#D97706]/30 text-center">
              <div className="text-xs font-system text-[#F59E0B] uppercase mb-2">Combat power index</div>
              <div data-testid="combat-power" className="font-orbitron text-4xl sm:text-5xl font-black text-[#F59E0B] break-all">
                {combatPower.toLocaleString()}
              </div>
           </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
