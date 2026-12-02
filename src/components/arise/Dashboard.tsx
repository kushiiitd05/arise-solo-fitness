"use client";

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ATTRIBUTE_KEYS, composeLoadoutStats } from "@/lib/game/loadoutStats";
import { GameState, DailyQuest } from "@/lib/gameReducer";
import {
  LayoutDashboard, Ghost, Package, DoorOpen, Swords, Zap,
  Settings2, Shield, Sparkles, Activity, Swords as SwordsIcon, Trophy, Users, BookOpen
} from "lucide-react";
import MissionControl from "./MissionControl";
import HunterCodex from "./HunterCodex";
import MilestoneArcs from "./MilestoneArcs";
import { questExerciseType, questProgress, questUnitLabel } from "./missionProgress";
import BossEvent from "./BossEvent";
import ShadowArmy from "./ShadowArmy";
import ShadowArchive from "./ShadowArchive";
import Inventory from "./Inventory";
import DungeonGate from "./DungeonGate";
import Arena from "./Arena";
import Profile from "./Profile";
import QuestBoard from "./QuestBoard";
import WorkoutEngine from "./WorkoutEngine";
import Settings from "./Settings";
import Leaderboard from "./Leaderboard";
import GuildHall from "./GuildHall";
import AchievementHall from "./AchievementHall";
import { achievementStatuses } from "./AchievementHall.progress";
import Reader from "./Reader";
import DashboardHeader from "./Dashboard.Header";
import DailyReset from "./Dashboard.DailyReset";
import ChapterLog from "./Dashboard.ChapterLog";
import RewardLog from "./RewardLog";
import DemoNotice, { type DemoNoticeKind } from "./Dashboard.DemoNotice";
import { ProgressFill } from "@/components/system/ProgressFill";
import { earnedCount, unlockedChapters } from "@/lib/content/rewardProgress";
import { useChapterLinks } from "@/lib/content/useChapterLinks";
import RankTrialEngine from "./RankTrialEngine";
import RankUpCeremony from "./RankUpCeremony";
import ChapterUnlockCeremony from "./ChapterUnlockCeremony";
import { ErrorBoundary } from "@/components/system/ErrorBoundary";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { systemAudio } from "@/lib/audio";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface DashboardProps {
  state: GameState;
  dispatch: React.Dispatch<any>;
  demoMode?: boolean;
}

export default function Dashboard({ state, dispatch, demoMode = false }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<"STATUS" | "SHADOWS" | "STORAGE" | "GATES" | "ARENA" | "GUILD" | "ARCHIVE">("STATUS");
  const [showProfile, setShowProfile] = useState(false);
  const [showQuestBoard, setShowQuestBoard] = useState(false);
  const [showWorkout, setShowWorkout] = useState(false);
  const [workoutQuest, setWorkoutQuest] = useState<DailyQuest | undefined>();
  const startMission = (quest?: DailyQuest) => { setWorkoutQuest(quest); setShowWorkout(true); };
  const [showSettings, setShowSettings] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [demoNotice, setDemoNotice] = useState<DemoNoticeKind | null>(null);
  const [showTrial, setShowTrial] = useState(false);
  const [showRankUp, setShowRankUp] = useState(false);
  const [rankUpResult, setRankUpResult] = useState<{
    oldRank: string; newRank: string; xpBonus: number; statPoints: number;
  } | null>(null);
  const [showChapterUnlock, setShowChapterUnlock] = useState(false);
  const [chapterUnlockData, setChapterUnlockData] = useState<{
    id: string; title: string; number: number;
  } | null>(null);
  const [showRewardLog, setShowRewardLog] = useState(false);

  const { user, stats, dailyQuests, chapters, shadows } = state;
  const rank = user.rank || "E";
  const activeChapter = chapters.find(chapter => chapter.id === state.activeChapterId);
  // Private reading links are requested only once the log or reader is open.
  const chapterLinks = useChapterLinks(showRewardLog || Boolean(activeChapter));
  const planCleared = dailyQuests.length > 0 && dailyQuests.every(quest => quest.completed);
  const selectChapter = (id: string) => dispatch({ type: "SELECT_CHAPTER", payload: id });

  const prevRankRef = useRef<string>(rank);
  const [arenaJustUnlocked, setArenaJustUnlocked] = useState(false);
  const [extractionTokens, setExtractionTokens] = useState(0);

  useEffect(() => {
    if (prevRankRef.current === "E" && rank !== "E") {
      setArenaJustUnlocked(true);
      const t = setTimeout(() => setArenaJustUnlocked(false), 4000);
      return () => clearTimeout(t);
    }
    prevRankRef.current = rank;
  }, [rank]);

  // Fetch extraction tokens at mount — stored as local state (not in GameState)
  useEffect(() => {
    if (!user.id || user.id === "local-user") return;
    const fetchTokens = async () => {
      try {
        const { supabase } = await import("@/lib/supabase");
        const { data, error } = await supabase
          .from("users")
          .select("extraction_tokens")
          .eq("id", user.id)
          .maybeSingle();
        // Column may not exist on older DB instances — silently fall back to 0
        if (!error && data?.extraction_tokens !== undefined) {
          setExtractionTokens(data.extraction_tokens ?? 0);
        }
      } catch (err) {
        console.error("[Dashboard] Token fetch error:", err);
      }
    };
    fetchTokens();
  }, [user.id]);

  const refreshLoadout = async () => {
    try {
      const { loadUser } = await import("@/lib/services/userService");
      const { getUserInventory } = await import("@/lib/services/inventoryService");
      const { getUserShadows } = await import("@/lib/services/shadowService");
      const [profile, items, owned] = await Promise.all([loadUser(user.id), getUserInventory(user.id), getUserShadows(user.id)]);
      if (!profile.stats) throw new Error("Could not refresh base attributes");
      const base = { ...state.stats };
      for (const key of ATTRIBUTE_KEYS) base[key] = profile.stats[key] ?? 10;
      const ids = owned.map(shadow => shadow.shadow_id);
      const updated = composeLoadoutStats(base, items, ids);
      dispatch({ type: "SET_USER", payload: { stats: updated } });
      dispatch({ type: "SET_DATA", payload: { stats: updated, shadows: ids } });
      setExtractionTokens(profile.user?.extraction_tokens ?? 0);
    } catch {
      dispatch({ type: "ADD_NOTIFICATION", payload: { type: "SYSTEM", title: "Loadout could not sync", body: "Reopen your hunter profile to retry.", icon: "!" } });
    }
  };

  const handleChapterUnlocked = (newCount: number) => {
    // newCount is 1-based total unlocked; index of newly unlocked chapter is newCount - 1
    const newlyUnlocked = state.chapters?.[newCount - 1];
    if (!newlyUnlocked) return;
    setChapterUnlockData({ id: newlyUnlocked.id, title: newlyUnlocked.title, number: newCount });
    setShowChapterUnlock(true);
    dispatch({ type: "SET_DATA", payload: { chapters: unlockedChapters(state.chapters, newCount) } });
  };

  const RANK_D_LEVEL = 10;
  const rankDProgress = Math.min(100, Math.round(((user.level - 1) / (RANK_D_LEVEL - 1)) * 100));
  const levelsToRankD = Math.max(0, RANK_D_LEVEL - user.level);

  const earnedAchievements = achievementStatuses(state).filter(achievement => achievement.completed);

  const TABS = [
    { id: "STATUS", label: "STATUS", icon: <LayoutDashboard size={20} /> },
    { id: "SHADOWS", label: "SHADOWS", icon: <Ghost size={20} /> },
    { id: "STORAGE", label: "STORAGE", icon: <Package size={20} /> },
    { id: "GATES", label: "GATES", icon: <DoorOpen size={20} /> },
    { id: "ARENA", label: "ARENA", icon: <Swords size={20} /> },
    { id: "GUILD", label: "GUILD", icon: <Users size={20} /> },
    { id: "ARCHIVE", label: "ARCHIVE", icon: <BookOpen size={20} /> },
  ];

  const MOBILE_TABS = [
    { id: "STATUS",  label: "STATUS",  icon: <LayoutDashboard size={22} /> },
    { id: "GATES",   label: "GATES",   icon: <DoorOpen size={22} /> },
    { id: "STORAGE", label: "STORAGE", icon: <Package size={22} /> },
    { id: "ARENA",   label: "ARENA",   icon: <Swords size={22} /> },
    { id: "SHADOWS", label: "SHADOWS", icon: <Ghost size={22} /> },
    { id: "GUILD",   label: "GUILD",   icon: <Users size={22} /> },
    { id: "ARCHIVE", label: "ARCHIVE", icon: <BookOpen size={22} /> },
  ];

  const rankColors: Record<string, string> = {
    S: "#F59E0B", A: "#EF4444", B: "#8B5CF6", C: "#06B6D4", D: "#10B981", E: "#94A3B8"
  };
  const currentRankColor = rankColors[rank] || "#94A3B8";

  return (
    <div className="hunter-dashboard bg-[#030308] min-h-screen text-[#E2E8F0] font-exo relative overflow-hidden flex flex-col selection:bg-[#7C3AED]/30">
      {/* ── NAVIGATION LEFT BAR ── */}
      <nav className="fixed left-0 top-0 bottom-0 w-20 z-50 bg-[#080514] border-r border-[#7C3AED]/20 flex flex-col items-center py-10 hidden lg:flex">
        {/* Top accent line */}
        <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#7C3AED]/40 to-transparent" />

        <button
          type="button"
          aria-label="Return to mission control"
          className="w-12 h-12 mb-12 flex items-center justify-center rounded-[14px] transition-transform hover:scale-110 active:scale-95"
          style={{ background: "linear-gradient(135deg, #7C3AED, #A855F7)" }}
          onClick={() => setActiveTab("STATUS")}
        >
          <Zap size={24} className="text-[#030308]" />
        </button>

        <div className="flex-1 flex flex-col gap-6">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => { setActiveTab(tab.id as any); setShowWorkout(false); }}
              className={cn(
                "relative p-4 rounded-xl transition-colors group",
                activeTab === tab.id
                  ? "text-[#7C3AED] bg-[#7C3AED]/10"
                  : "text-[#94A3B8] hover:text-[#E2E8F0] hover:bg-white/5"
              )}
              title={tab.label}
              aria-label={`${tab.label.toLowerCase()} tab`}
              aria-current={activeTab === tab.id ? "page" : undefined}
            >
              <div className={cn("transition-transform group-hover:scale-110 duration-300", activeTab === tab.id && "drop-shadow-[0_0_10px_rgba(124,58,237,0.9)]")}>
                {tab.icon}
              </div>
              {activeTab === tab.id && (
                <>
                  {/* Active indicator — left glow bar */}
                  <motion.div
                    layoutId="nav-line"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-7 rounded-r-full"
                    style={{ background: "#7C3AED", boxShadow: "0 0 12px rgba(124,58,237,1), 0 0 24px rgba(124,58,237,0.5)" }}
                  />
                  {/* Tooltip label */}
                  <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2 py-1 rounded bg-[#0a0a14] border border-[#7C3AED]/30 text-[11px] font-mono font-black tracking-widest text-[#c4b5fd] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    {tab.label}
                  </div>
                </>
              )}
            </button>
          ))}
        </div>

        <button
          aria-label="Open settings"
          onClick={() => demoMode ? setDemoNotice("settings") : setShowSettings(true)}
          className="p-4 text-[#94A3B8] hover:text-[#E2E8F0] transition-colors group hover:bg-white/5 rounded-xl"
        >
          <Settings2 size={22} className="group-hover:rotate-90 transition-transform duration-500" />
        </button>
        {/* Bottom accent line */}
        <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#7C3AED]/20 to-transparent" />
      </nav>

      <div className="lg:pl-20 flex-1 flex flex-col relative z-10 h-full overflow-hidden">
        <DashboardHeader
          state={state}
          rankColor={currentRankColor}
          demoMode={demoMode}
          onProfile={() => setShowProfile(true)}
          onQuests={() => setShowQuestBoard(true)}
          onArise={() => startMission()}
        />

        {/* ── MAIN CONTENT ── */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 lg:p-10 no-scrollbar pb-32">
          <AnimatePresence mode="wait">
            {demoMode && !["STATUS", "SHADOWS", "GATES", "ARCHIVE"].includes(activeTab) && (<section className="max-w-3xl mx-auto system-panel p-8 sm:p-12 text-center"><Shield className="mx-auto text-cyan-300 mb-5" size={38} /><h2 className="text-2xl text-white font-bold mb-3">Your next gate is waiting.</h2><p className="text-slate-400 leading-relaxed mb-6">Sign in to use {activeTab.toLowerCase()}, save your hunter online, and continue beyond the demo.</p><a href="/" className="inline-flex rounded-xl bg-cyan-300 text-slate-950 px-6 py-3 font-bold">Awaken your hunter</a><button onClick={() => setActiveTab("STATUS")} className="block mx-auto mt-5 text-sm text-violet-300">Return to mission control</button></section>)}
            {activeTab === "ARCHIVE" && (
              <div key="archive" className="space-y-10">
                <HunterCodex state={state} onTrain={() => startMission()} />
                <MilestoneArcs earnedCount={earnedCount(state.chapters)} />
              </div>
            )}
            {activeTab === "STATUS" && (
              <motion.div key="status" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="max-w-7xl mx-auto space-y-6 sm:space-y-10">
                <MissionControl state={state} onTrain={startMission} onQuests={() => setShowQuestBoard(true)} onTrial={() => demoMode ? setShowProfile(true) : setShowTrial(true)} />
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
                  {[
                    { label: "STRENGTH",  val: stats.strength,     hexColor: "#EF4444", icon: <Zap size={20} /> },
                    { label: "AGILITY",   val: stats.agility,      hexColor: "#38BDF8", icon: <Sparkles size={20} /> },
                    { label: "VITALITY",  val: stats.vitality,     hexColor: "#22C55E", icon: <Shield size={20} /> },
                    { label: "INTEL",     val: stats.intelligence, hexColor: "#A855F7", icon: <Activity size={20} /> },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="relative group hover:-translate-y-1 cursor-default"
                      style={{
                        background: `rgba(8,5,20,0.85)`,
                        border: `1px solid ${s.hexColor}20`,
                        borderRadius: "20px",
                        padding: "clamp(16px, 2.3vw, 28px)",
                        transition: "transform 0.3s cubic-bezier(0.4,0,0.2,1)",
                      }}
                    >
                      {/* Corner top-left accent */}
                      <div className="absolute top-0 left-0 w-4 h-4" style={{ borderTop: `2px solid ${s.hexColor}40`, borderLeft: `2px solid ${s.hexColor}40`, borderTopLeftRadius: "20px" }} />
                      {/* Corner bottom-right accent */}
                      <div className="absolute bottom-0 right-0 w-4 h-4" style={{ borderBottom: `2px solid ${s.hexColor}20`, borderRight: `2px solid ${s.hexColor}20`, borderBottomRightRadius: "20px" }} />

                      <div className="flex justify-between items-start mb-6">
                        <span className="system-readout text-[11px] text-slate-300 font-black tracking-widest">{s.label}</span>
                        <span
                          className="transition-transform group-hover:scale-125 duration-500"
                          style={{ color: s.hexColor, filter: `drop-shadow(0 0 6px ${s.hexColor}80)` }}
                        >
                          {s.icon}
                        </span>
                      </div>
                      <div
                        className="text-5xl font-orbitron font-black tracking-widest mb-5"
                        style={{ color: "#E2E8F0", textShadow: `0 0 20px ${s.hexColor}30` }}
                      >
                        {s.val}
                      </div>
                      {/* Animated stat bar */}
                      <div className="h-[2px] rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.05)" }}>
                        <ProgressFill percent={s.val} style={{ background: s.hexColor }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 sm:gap-10 items-start">
                   <div className="xl:col-span-2 space-y-6 sm:space-y-10">
                      <div className="system-panel p-5 sm:p-8">
                         <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-8">
                            <div>
                               <h2 className="text-2xl font-black text-[#E2E8F0] tracking-tight uppercase italic underline underline-offset-8 decoration-[#7C3AED]/40">Daily quests</h2>
                               <p className="system-readout text-[11px] text-slate-300 mt-3 tracking-wide">REAL WORK / REAL PROGRESS</p>
                            </div>
                            <DailyReset demoMode={demoMode} />
                         </div>
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {(dailyQuests || []).slice(0, 4).map((q: any) => {
                              const pct = questProgress(q);
                              const isComplete = pct >= 100;
                              const diffColor = q.difficulty === "HARD" ? "#EF4444" : q.difficulty === "EASY" ? "#10B981" : "#06B6D4";
                              return (
                                <div
                                  key={q.id}
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`${q.completed ? "Review" : "Train"} ${q.name}`}
                                  onClick={() => questExerciseType(q) && !q.completed ? startMission(q) : setShowQuestBoard(true)}
                                  onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); questExerciseType(q) && !q.completed ? startMission(q) : setShowQuestBoard(true); } }}
                                  className="flex items-center gap-5 group cursor-pointer relative overflow-hidden"
                                  style={{
                                    padding: "20px",
                                    background: isComplete ? "rgba(6,182,212,0.04)" : "rgba(3,3,8,0.8)",
                                    border: `1px solid ${isComplete ? "rgba(6,182,212,0.2)" : "rgba(255,255,255,0.05)"}`,
                                    borderLeft: `3px solid ${isComplete ? "#06B6D4" : diffColor}`,
                                    borderRadius: "20px",
                                  }}
                                >
                                  <div className="absolute inset-0 bg-gradient-to-r from-[#7C3AED]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                                  <div className="text-4xl group-hover:scale-110 transition-transform duration-300 relative z-10">{q.icon}</div>
                                  <div className="flex-1 min-w-0 relative z-10">
                                    <div className="flex justify-between items-end mb-2">
                                      <span className="system-readout text-xs font-black uppercase tracking-wide" style={{ color: isComplete ? "#06B6D4" : "#E2E8F0" }}>
                                        {isComplete ? "✓ " : ""}{q.name}
                                      </span>
                                      <span className="system-readout text-[11px] font-black tabular-nums" style={{ color: isComplete ? "#06B6D4" : "#A855F7" }}>
                                        {q.current || 0}/{q.target}{questExerciseType(q) ? ` ${questUnitLabel(q)}` : ""}
                                      </span>
                                    </div>
                                    <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                                      <ProgressFill percent={pct} style={{ background: isComplete ? "#38BDF8" : "linear-gradient(90deg, #7C3AED, #06B6D4)" }} />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                         </div>
                      </div>
                      {!demoMode && <ErrorBoundary><BossEvent state={state} dispatch={dispatch} onChapterUnlocked={handleChapterUnlocked} onRewardClaimed={refreshLoadout} /></ErrorBoundary>}
                   </div>
                   <div className="space-y-6 sm:space-y-10">
                      <div className="system-panel p-5 sm:p-8">
                         <h2 className="text-xs font-black text-[#8cd7ee] mb-6 system-readout tracking-widest uppercase">SYSTEM_LOGS</h2>
                         <ChapterLog chapters={chapters} planCleared={planCleared} onSelect={selectChapter} onOpenLog={() => setShowRewardLog(true)} />
                      </div>
                      <button type="button" aria-label="Shadow army command" className="system-panel block w-full text-left p-5 sm:p-8 group" onClick={() => setActiveTab("SHADOWS")}>
                         <span className="block system-readout text-[11px] text-slate-300 mb-4 font-black tracking-widest uppercase">SHADOW_ARMY_COMMAND</span>
                         <span className="flex items-end justify-between">
                            <span className="text-6xl font-orbitron font-black text-[#b6a2f5] group-hover:scale-110 transition-transform">{shadows?.length || 0}</span>
                            <span className="system-readout text-[11px] text-[#b6a2f5] font-black tracking-widest uppercase">ARISE →</span>
                         </span>
                      </button>
                      <button type="button" aria-label="World rankings" className="system-panel block w-full text-left p-5 sm:p-8 group" onClick={() => demoMode ? setDemoNotice("rankings") : setShowLeaderboard(true)}>
                        <span className="block system-readout text-[11px] text-slate-300 mb-4 font-black tracking-widest uppercase">WORLD_RANKINGS</span>
                        <span className="flex items-end justify-between">
                          <Trophy size={36} className="text-[#F59E0B] group-hover:scale-110 transition-transform" />
                          <span className="system-readout text-[11px] text-[#F59E0B] font-black tracking-widest uppercase">{demoMode ? "SIGN-IN ONLY" : "VIEW →"}</span>
                        </span>
                      </button>
                      <button type="button" className="system-panel block w-full text-left p-5 sm:p-8 group" onClick={() => setShowAchievements(true)}>
                        <span className="system-readout text-[11px] text-slate-300 mb-4 font-black tracking-widest uppercase flex items-center gap-2">
                          <Trophy size={14} className="text-[#F59E0B]" />
                          ACHIEVEMENTS
                        </span>
                        {earnedAchievements.length > 0 ? (
                          <span className="block space-y-2 mb-4">
                            {earnedAchievements.slice(0, 3).map(achievement => (
                              <span key={achievement.id} className="flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
                                <span className="system-readout text-[11px] text-[#E2E8F0] font-black uppercase tracking-wide">{achievement.name}</span>
                              </span>
                            ))}
                          </span>
                        ) : (
                          <span className="block system-readout text-[11px] text-slate-300 mb-4">No achievements yet. Start training.</span>
                        )}
                        <span className="block system-readout text-[11px] text-[#F59E0B] font-black tracking-widest uppercase">View All →</span>
                      </button>
                   </div>
                </div>
              </motion.div>
            )}

            {demoMode && activeTab === "SHADOWS" && <ShadowArchive key="shadow-preview" />}
            {demoMode && activeTab === "GATES" && <DungeonGate key="gate-preview" isOpen onEnter={() => startMission()} />}
            {!demoMode && activeTab === "SHADOWS" && (
              <motion.div key="shadows" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="max-w-7xl mx-auto">
                <ErrorBoundary><ShadowArmy
                  userId={user.id}
                  shadows={shadows}
                  stats={stats}
                  extractionTokens={extractionTokens}
                  dispatch={dispatch}
                  onExtractionChange={refreshLoadout}
                /></ErrorBoundary>
              </motion.div>
            )}

            {!demoMode && activeTab === "STORAGE" && (
              <motion.div key="inv" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} className="max-w-7xl mx-auto">
                <ErrorBoundary><Inventory
                  userId={user.id}
                  dispatch={dispatch}
                  onEquipChange={refreshLoadout}
                /></ErrorBoundary>
              </motion.div>
            )}

            {!demoMode && activeTab === "GATES" && (
              <motion.div key="gates" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} className="max-w-7xl mx-auto">
                <ErrorBoundary><DungeonGate isOpen={true} onEnter={() => setShowWorkout(true)} /></ErrorBoundary>
              </motion.div>
            )}

            {!demoMode && activeTab === "ARENA" && (
              <motion.div key="arena" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-4xl mx-auto py-20">
                {arenaJustUnlocked && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="mb-8 p-6 border border-[#22C55E]/60 rounded-2xl bg-[#22C55E]/10 text-center shadow-[0_0_40px_rgba(34,197,94,0.2)]"
                  >
                    <p className="font-orbitron font-black text-[#22C55E] text-lg tracking-[0.3em] uppercase">
                      COMBAT AUTHORIZATION GRANTED
                    </p>
                  </motion.div>
                )}
                {rank === "E" ? (
                  <div className="system-panel p-6 sm:p-20 text-center border-[#EF4444]/30 relative overflow-hidden">
                    <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#EF4444]/50 to-transparent" />
                    <SwordsIcon size={80} className="text-[#EF4444] mx-auto mb-10" />
                    <h2 className="text-2xl sm:text-4xl font-orbitron font-black text-[#EF4444] mb-6 uppercase break-words">Arena_Locked</h2>
                    <p className="system-readout text-[#94A3B8] text-sm max-w-lg mx-auto leading-relaxed mb-10 italic">
                      Combat authorization denied. PvP access restricted to Rank D hunters.
                      Current Rank: {rank}. Levels to Rank D: {levelsToRankD}.
                    </p>
                    <div className="max-w-xs mx-auto mb-10">
                      <div className="flex justify-between text-[11px] font-share-tech-mono text-[#94A3B8] mb-2 uppercase tracking-widest">
                        <span>Rank E</span>
                        <span>{rankDProgress}%</span>
                        <span>Rank D</span>
                      </div>
                      <div className="h-2 bg-white/5 rounded-full overflow-hidden border border-white/10">
                        <ProgressFill percent={rankDProgress} className="bg-gradient-to-r from-[#EF4444] to-[#7C3AED]" />
                      </div>
                    </div>
                    <button onClick={() => setActiveTab("STATUS")} className="px-10 py-4 border border-[#EF4444]/40 text-[#EF4444] font-orbitron font-black text-[11px] tracking-widest hover:bg-[#EF4444]/10 transition-all uppercase rounded-xl">Revert_to_Safety</button>
                  </div>
                ) : (
                  <ErrorBoundary><Arena state={state} dispatch={dispatch} onClose={() => setActiveTab("STATUS")} /></ErrorBoundary>
                )}
              </motion.div>
            )}
            {!demoMode && activeTab === "GUILD" && (
              <motion.div key="guild" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-4xl mx-auto">
                <ErrorBoundary><GuildHall state={state} /></ErrorBoundary>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>

      <AnimatePresence>
        {showProfile && (
          <ErrorBoundary key="profile">
            <Profile
              state={state}
              onClose={() => setShowProfile(false)}
              onTrialStart={() => { setShowProfile(false); if (demoMode) setDemoNotice("trial"); else setShowTrial(true); }}
            />
          </ErrorBoundary>
        )}
        {showQuestBoard && <ErrorBoundary key="quests"><QuestBoard state={state} dispatch={dispatch} demoMode={demoMode} onTrain={quest => { setShowQuestBoard(false); startMission(quest); }} onClose={() => setShowQuestBoard(false)} /></ErrorBoundary>}
        {showWorkout && (
          <ErrorBoundary key="workout">
            <WorkoutEngine
              state={state}
              dispatch={dispatch}
              onClose={() => setShowWorkout(false)}
              onChapterUnlocked={handleChapterUnlocked}
              demoMode={demoMode}
              initialQuest={workoutQuest}
            />
          </ErrorBoundary>
        )}
        {showTrial && (
          <ErrorBoundary key="trial">
            <RankTrialEngine
              state={state}
              dispatch={dispatch}
              onClose={() => setShowTrial(false)}
              onTrialPass={(result) => {
                setShowTrial(false);
                setRankUpResult(result);
                setShowRankUp(true);
              }}
            />
          </ErrorBoundary>
        )}
        {showRankUp && rankUpResult && (
          <ErrorBoundary key="rankup">
            <RankUpCeremony
              oldRank={rankUpResult.oldRank}
              newRank={rankUpResult.newRank}
              xpBonus={rankUpResult.xpBonus}
              statPoints={rankUpResult.statPoints}
              dispatch={dispatch}
              onDismiss={() => {
                setShowRankUp(false);
                setRankUpResult(null);
                // Rank state was already updated by dispatch({ type: "SET_USER" }) inside
                // RankTrialEngine.handleTrialPass when /api/rank/advance responded successfully.
                // No additional SET_USER dispatch needed here.
              }}
            />
          </ErrorBoundary>
        )}
        {showChapterUnlock && chapterUnlockData && (
          <ErrorBoundary key="chapter-unlock">
            <ChapterUnlockCeremony
              chapterTitle={chapterUnlockData.title}
              chapterNumber={chapterUnlockData.number}
              dispatch={dispatch}
              onRead={() => {
                selectChapter(chapterUnlockData.id);
                setShowChapterUnlock(false);
                setChapterUnlockData(null);
              }}
              onDismiss={() => {
                setShowChapterUnlock(false);
                setChapterUnlockData(null);
              }}
            />
          </ErrorBoundary>
        )}
        {showSettings && !demoMode && <ErrorBoundary key="settings"><Settings state={state} dispatch={dispatch} onClose={() => setShowSettings(false)} /></ErrorBoundary>}
        {showLeaderboard && !demoMode && <ErrorBoundary key="leaderboard"><Leaderboard state={state} onClose={() => setShowLeaderboard(false)} /></ErrorBoundary>}
        {showAchievements && (
          <motion.div
            key="achievements"
            initial={{ opacity: 0, x: "100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: "100%" }}
            transition={{ type: "tween", duration: 0.25 }}
            className="fixed inset-0 z-[200] bg-[#030308] overflow-y-auto"
          >
            <ErrorBoundary><AchievementHall onClose={() => setShowAchievements(false)} state={state} /></ErrorBoundary>
          </motion.div>
        )}
        {demoNotice && <DemoNotice key="demo-notice" kind={demoNotice} onClose={() => setDemoNotice(null)} />}
        {showRewardLog && (
          <ErrorBoundary key="reward-log">
            <RewardLog chapters={chapters} links={chapterLinks} planCleared={planCleared} onSelect={selectChapter} onClose={() => setShowRewardLog(false)} />
          </ErrorBoundary>
        )}
        {activeChapter && (
          <ErrorBoundary key="reader">
            <Reader
              chapter={activeChapter}
              sourceUrl={chapterLinks.urlFor(activeChapter.id)}
              linkStatus={chapterLinks.status}
              onClose={() => dispatch({ type: "CLOSE_READER" })}
              onOpen={() => dispatch({ type: "OPEN_CHAPTER", payload: { id: activeChapter.id, at: new Date().toISOString() } })}
              onMarkRead={() => dispatch({ type: "MARK_CHAPTER_READ", payload: { id: activeChapter.id, at: new Date().toISOString() } })}
            />
          </ErrorBoundary>
        )}
      </AnimatePresence>

      {/* ── MOBILE BOTTOM NAV ── */}
      <nav
        className="flex lg:hidden fixed bottom-0 left-0 right-0 z-50"
        style={{
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          background: "rgba(8,5,20,0.97)",
          borderTop: "1px solid rgba(124,58,237,0.2)",
        }}
      >
        {/* Top accent line */}
        <div className="absolute top-0 left-0 right-0 h-[1px]" style={{ background: "linear-gradient(to right, transparent, rgba(124,58,237,0.5), transparent)" }} />

        {MOBILE_TABS.map(tab => (
          <button
            key={tab.id}
            aria-label={`${tab.label.toLowerCase()} tab`}
            aria-current={activeTab === tab.id ? "page" : undefined}
            onClick={() => {
              setActiveTab(tab.id as "STATUS" | "SHADOWS" | "STORAGE" | "GATES" | "ARENA" | "GUILD" | "ARCHIVE");
              systemAudio?.playClick();
            }}
            className="flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center py-2 gap-1 relative"
          >
            {/* Active glow indicator dot above icon */}
            {activeTab === tab.id && (
              <motion.div
                layoutId="mobile-nav-dot"
                className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2px] rounded-full"
                style={{ background: "#7C3AED", boxShadow: "0 0 8px rgba(124,58,237,0.8)" }}
              />
            )}
            <span
              style={{
                color: activeTab === tab.id ? "#7C3AED" : "#94A3B8",
                filter: activeTab === tab.id ? "drop-shadow(0 0 8px rgba(124,58,237,0.8))" : "none",
              }}
            >
              {tab.icon}
            </span>
            <span
              className="text-[10px] font-orbitron font-black uppercase"
              style={{ color: activeTab === tab.id ? "#c4b5fd" : "#cbd5e1" }}
            >
              {tab.label}
            </span>
          </button>
        ))}
      </nav>
    </div>
  );
}
