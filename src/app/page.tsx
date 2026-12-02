"use client";

import { useEffect, useReducer, useState } from "react";
import Link from "next/link";
import { AnimatePresence } from "framer-motion";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import AwakeningScreen from "@/components/arise/AwakeningScreen";
import Dashboard from "@/components/arise/Dashboard";
import PenaltyZone from "@/components/arise/PenaltyZone";
import SystemNotification from "@/components/system/SystemNotification";
import { gameReducer, initialState, xpForLevel } from "@/lib/gameReducer";
import { loadUser, createUser } from "@/lib/services/userService";
import { getDailyQuests, checkPenaltyZone } from "@/lib/services/questService";
import { composeLoadoutStats } from "@/lib/game/loadoutStats";
import { applyReadingLog, loadReadingLog, saveReadingLog } from "@/lib/content/readingLog";
import { unlockedChapters } from "@/lib/content/rewardProgress";
import { getUserInventory } from "@/lib/services/inventoryService";

/** Map raw Supabase row fields (snake_case) to GameState user shape (camelCase) */
function mapDbUserToState(dbUser: any, dbStats: any) {
  return {
    id:           dbUser.id,
    username:     dbUser.username,
    email:        dbUser.email,
    avatar:       dbUser.avatar_url ?? null,
    title:        dbUser.title ?? "E-Rank Hunter",
    level:        dbUser.level ?? 1,
    currentXp:    dbUser.current_xp ?? 0,
    xpToNextLevel: xpForLevel(dbUser.level ?? 1),
    rank:         dbUser.hunter_rank ?? "E",
    jobClass:     dbUser.job_class ?? "NONE",
    createdAt:    dbUser.created_at ?? new Date().toISOString(),
    stats: dbStats ? {
      strength:       dbStats.strength ?? 10,
      vitality:       dbStats.vitality ?? 10,
      agility:        dbStats.agility ?? 10,
      intelligence:   dbStats.intelligence ?? 10,
      perception:     dbStats.perception ?? 10,
      sense:          dbStats.sense ?? 10,
      availablePoints: dbStats.available_stat_points ?? 0,
      manaSpent:      dbStats.mana_spent ?? 0,
      totalWorkouts:  dbStats.total_workouts_completed ?? dbStats.total_workouts ?? 0,
      currentStreak:  dbStats.current_streak ?? 0,
      longestStreak:  dbStats.longest_streak ?? 0,
      totalCalories:  dbStats.total_calories_burned ?? 0,
      totalXpEarned:  dbStats.total_xp_earned ?? 0,
      pvpRating:      dbStats.pvp_rating ?? 1000,
      pvpWins:        dbStats.pvp_wins ?? 0,
      pvpLosses:      dbStats.pvp_losses ?? 0,
      trialLastFailedAt: dbStats.trial_last_failed_at ?? null,
    } : undefined,
  };
}

export default function Home() {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [state, dispatch] = useReducer(gameReducer, initialState);

  useEffect(() => {
    if (!isSupabaseConfigured) { setIsLoading(false); return; }
    let active = true;
    let generation = 0;
    const hydrate = async (userId: string) => {
      const currentGeneration = ++generation;
      const dbData = await loadUser(userId);
      if (!active || currentGeneration !== generation) return;
      if (!dbData.user) { setLoadError("Your hunter profile could not be loaded. Please sign in again."); return; }
      const [inventory, shadowRows, quests, penalty] = await Promise.all([
        getUserInventory(userId),
        import("@/lib/services/shadowService").then(m => m.getUserShadows(userId)),
        getDailyQuests(userId),
        checkPenaltyZone(userId),
      ]);
      if (!active || currentGeneration !== generation) return;
      const base = mapDbUserToState(dbData.user, dbData.stats);
      const shadowIds = shadowRows.map((s: { shadow_id: string }) => s.shadow_id);
      const stats = composeLoadoutStats({ ...initialState.stats, ...base.stats }, inventory, shadowIds);
      const unlocked = dbData.user.chapters_unlocked ?? 1;
      dispatch({ type: "SET_DATA", payload: {
        user: { ...initialState.user, ...base, stats }, stats, shadows: shadowIds,
        chapters: applyReadingLog(
          unlockedChapters(initialState.chapters, unlocked),
          loadReadingLog(localStorage, userId),
        ),
        isPenaltyZone: penalty,
      } });
      if (quests?.quests?.length) dispatch({ type: "SET_DAILY_QUESTS", payload: quests.quests });
      setLoadError("");
    };
    const refresh = async () => {
      try {
        // Local snapshots must never establish an authenticated identity.
        localStorage.removeItem("arise_game_state");
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (session?.user) await hydrate(session.user.id);
      } catch {
        if (active) setLoadError("The cloud connection could not be restored. Retry or explore the local demo.");
      } finally { if (active) setIsLoading(false); }
    };
    void refresh();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        generation++;
        dispatch({ type: "SET_DATA", payload: initialState });
      } else if (event === "SIGNED_IN" && session?.user) {
        // Leave the auth callback before invoking further Supabase requests.
        setTimeout(() => {
          if (!active) return;
          void hydrate(session.user.id).catch(() => {
            if (active) setLoadError("Your hunter profile could not sync. Please retry.");
          });
        }, 0);
      }
    });
    return () => { active = false; generation++; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (state.user.id) saveReadingLog(localStorage, state.user.id, state.chapters);
  }, [state.user.id, state.chapters]);

  const handleAwaken = async (username: string, jobClass: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) throw new Error("A confirmed sign-in is required before awakening.");
    setIsLoading(true);
    try {
      const created = await createUser({ id: session.user.id, username, email: session.user.email || "",
        avatar: session.user.user_metadata?.avatar_url, jobClass });
      if (!created.success) throw new Error("Your hunter could not be saved. Please retry.");
      dispatch({ type: "AWAKEN", payload: { username, jobClass, id: session.user.id } });
      const quests = await getDailyQuests(session.user.id);
      if (quests?.quests?.length) dispatch({ type: "SET_DAILY_QUESTS", payload: quests.quests });
    } finally { setIsLoading(false); }
  };

  if (isLoading) return (
    <div role="status" className="min-h-screen bg-[#030308] flex items-center justify-center font-orbitron text-cyan-400 text-sm tracking-widest">
      Syncing hunter profile…
    </div>
  );

  const awakened = Boolean(state.user.id && state.user.jobClass !== "NONE");
  return (
    <main className="min-h-screen relative bg-[#030308] selection:bg-violet-500/30">
      {loadError && <div role="alert" className="relative z-50 border-b border-amber-400/30 bg-slate-950 p-4 text-center text-sm text-amber-200">
        {loadError} <button className="ml-3 underline" onClick={() => window.location.reload()}>Retry</button>
        <Link className="ml-3 underline" href="/demo">Try demo</Link>
      </div>}
      <SystemNotification notifications={state.notifications} onDismiss={id => dispatch({ type: "DISMISS_NOTIFICATION", payload: id })} />
      <AnimatePresence>{state.isPenaltyZone && <PenaltyZone key="penalty" onStart={() => dispatch({ type: "CLEAR_PENALTY" })} />}</AnimatePresence>
      {awakened ? <Dashboard state={state} dispatch={dispatch} /> : <AwakeningScreen onStart={handleAwaken} />}
    </main>
  );
}
