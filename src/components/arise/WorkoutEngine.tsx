import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Play, Pause, Camera, CameraOff, Zap, CheckCircle2, X, Loader2, RefreshCw, Target, Eye, HelpCircle } from "lucide-react";
import { COLORS } from "@/lib/constants";
import { GameState, DailyQuest, calculateIntensityRank, gameReducer } from "@/lib/gameReducer";
import ProgressionSequence from "./ProgressionSequence";
import { createProgressionReceipt, snapshotProgression, type ProgressionReceipt } from "@/lib/game/progressionReceipt";
import { useGameDialog } from "./useGameDialog";
import { questExerciseType } from "./missionProgress";
import { loadUser } from "@/lib/services/userService";
import { awardXp, logWorkout } from "@/lib/services/xpService";
import { PostureGuard, EXERCISE_DB, Landmark } from "@/lib/vision/repCounter";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { systemAudio } from "@/lib/audio";
import { generateAIOmission, getDifficultyMultiplier, Exercise } from "@/lib/services/exerciseService";
import { getDailyQuests } from "@/lib/services/questService";
import { supabase } from "@/lib/supabase";
import { generateWorkoutTagline } from '@/lib/ai/prompts/workoutPrompt';
import { aiCache } from '@/lib/ai/sessionCache';
import { TypingText } from '@/components/system/TypingText';
import { ExerciseGuideModal } from "@/components/arise/ExerciseGuideModal";

interface WorkoutEngineProps {
  state: GameState;
  dispatch: React.Dispatch<any>;
  onClose: () => void;
  onChapterUnlocked?: (newCount: number) => void;
  demoMode?: boolean;
  initialQuest?: DailyQuest;
}

export default function WorkoutEngine({ state, dispatch, onClose, onChapterUnlocked, demoMode = false, initialQuest }: WorkoutEngineProps) {
  const classArtwork: Record<string, string> = { FIGHTER: "jinwoo-portrait", ASSASSIN: "cha-haein", TANK: "baek-yoonho", MAGE: "choi-jongin", HEALER: "lee-joohee" };
  const trainingArtwork = `/art/${classArtwork[state.user.jobClass] || "jinwoo-portrait"}.webp`;
  const userLevel = state.user.level;
  const userRank = state.user.rank;
  const jobClass = state.user.jobClass as any;
  const mp = Math.max(0, state.user.level * state.stats.intelligence - ((state.user.stats as any)?.manaSpent || 0));
  const userId = state.user.id ?? "";

  // AI DIFFICULTY SCALING
  const baseDifficulty = 10 + Math.floor(userLevel * 0.75);
  const rankMultiplier = getDifficultyMultiplier(userRank);

  const [phase, setPhase] = useState<"select" | "active" | "complete">("select");
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [reps, setReps] = useState(0);
  const [flawlessReps, setFlawlessReps] = useState(0);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [targetReps, setTargetReps] = useState(initialQuest ? Math.max(1, Math.min(200, initialQuest.target - initialQuest.current)) : baseDifficulty);
  const [isRunning, setIsRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [arEnabled, setArEnabled] = useState(false);
  const [ghostVision, setGhostVision] = useState(false);
  const [xpEarned, setXpEarned] = useState(0);
  const [intensityRankStr, setIntensityRankStr] = useState("D");
  const [syncing, setSyncing] = useState(false);
  const [receipt, setReceipt] = useState<ProgressionReceipt | null>(null);
  const pendingChapter = useRef<number | null>(null);
  const closeWorkout = () => {
    onClose();
    if (pendingChapter.current !== null) {
      onChapterUnlocked?.(pendingChapter.current);
      pendingChapter.current = null;
    }
  };
  const dialogRef = useGameDialog(closeWorkout, !syncing);
  const [arLoading, setArLoading] = useState(false);
  const [loadingMissions, setLoadingMissions] = useState(true);
  const [workoutTagline, setWorkoutTagline] = useState<string | null>(null);
  const [guideExercise, setGuideExercise] = useState<Exercise | null>(null);
  const completingRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);
  const [syncError, setSyncError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [missionError, setMissionError] = useState("");
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const counterRef = useRef<PostureGuard | null>(null);
  const requestRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      streamRef.current?.getTracks().forEach(track => track.stop());
      landmarkerRef.current?.close();
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, []);

  useEffect(() => {
    const fetchMissions = async () => {
      setLoadingMissions(true);
      const basics: Exercise[] = [
        {id:"pushup",name:"Push-Ups",icon:"💪",type:"PUSHUP",muscle:"Chest / Triceps",xpPerRep:10,description:"Controlled bodyweight push-ups."},
        {id:"squat",name:"Squats",icon:"🦵",type:"SQUAT",muscle:"Legs / Glutes",xpPerRep:12,description:"Controlled bodyweight squats."},
        {id:"situp",name:"Sit-Ups",icon:"🔥",type:"SITUP",muscle:"Core",xpPerRep:15,description:"Controlled bodyweight sit-ups."},
      ];
      let generated = basics;
      try {
        generated = demoMode ? basics : await generateAIOmission(jobClass, userRank);
      } catch {
        if (mountedRef.current) setMissionError("Recommendations could not load. Choose a standard mission below.");
      }
      const type = initialQuest ? questExerciseType(initialQuest) : null;
      const matching = type ? basics.find(exercise => exercise.type === type) : undefined;
      const missionSet = matching && !generated.some(exercise => exercise.type === type) ? [matching, ...generated] : generated;
      if (!mountedRef.current) return;
      setExercises(missionSet);
      if (type) setSelectedExercise(missionSet.find(exercise => exercise.type === type) || null);
      setLoadingMissions(false);
    };
    fetchMissions();
  }, [userRank, jobClass, demoMode, initialQuest]);

  // AI workout tagline — fires after missions finish loading to avoid simultaneous Ollama requests
  useEffect(() => {
    if (demoMode || loadingMissions) return;
    const cacheKey = 'workout';
    if (aiCache.has(cacheKey)) {
      setWorkoutTagline(aiCache.get(cacheKey));
      return;
    }
    generateWorkoutTagline(jobClass ?? 'Fighter').then((tagline) => {
      if (tagline) {
        aiCache.set(cacheKey, tagline);
        setWorkoutTagline(tagline);
      }
    });
  }, [loadingMissions]); // fires once when loadingMissions flips to false

  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [isRunning]);

  useEffect(() => {
    if (reps >= targetReps && isRunning) {
       handleComplete();
    }
  }, [reps, targetReps, isRunning]);

  const predictWebcam = useCallback(() => {
    if (!videoRef.current || !landmarkerRef.current || !isRunning || !arEnabled) {
      requestRef.current = requestAnimationFrame(predictWebcam);
      return;
    }
    const startTimeMs = performance.now();
    const results = landmarkerRef.current.detectForVideo(videoRef.current, startTimeMs);
    if (results.landmarks && results.landmarks.length > 0 && counterRef.current) {
      const landmarks = results.landmarks[0] as unknown as Landmark[];
      const res = counterRef.current.update(landmarks);
      if (res.reps > reps) {
        setReps(res.reps);
        setFlawlessReps(res.flawless);
      }
      setWarnings(res.warnings);
    }
    requestRef.current = requestAnimationFrame(predictWebcam);
  }, [isRunning, arEnabled, reps]);

  useEffect(() => {
    if (arEnabled && isRunning) {
      requestRef.current = requestAnimationFrame(predictWebcam);
    } else {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    }
    return () => { if (requestRef.current) cancelAnimationFrame(requestRef.current); };
  }, [arEnabled, isRunning, predictWebcam]);

  // ── SPACEBAR = +1 REP ──────────────────────────────────
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat && phase === "active" && isRunning && !arEnabled && !(e.target instanceof HTMLElement && ["BUTTON", "INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName))) {
        e.preventDefault();
        systemAudio?.playClick();
        setReps(r => r + 1);

      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [phase, isRunning, arEnabled]);

  const presentSavedReward = (after: GameState, workoutXp: number, questXp: number) => {
    try {
      setReceipt(createProgressionReceipt(snapshotProgression(state), snapshotProgression(after), {
        id: crypto.randomUUID(), workoutXp, questXp, chaptersUnlocked: pendingChapter.current ?? undefined,
      }));
    } catch {
      // Saved progress remains valid even if stale snapshots cannot animate together.
      systemAudio?.playSuccess();
    }
  };

  const handleComplete = async () => {
    if (!selectedExercise || completingRef.current) return;
    completingRef.current = true;
    setIsRunning(false);
    setSyncError("");
    if (videoRef.current?.srcObject) {
      const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
      tracks.forEach(t => t.stop());
      videoRef.current.srcObject = null;
    }

    const rankStr = arEnabled ? calculateIntensityRank(reps, flawlessReps) : "B";
    setIntensityRankStr(rankStr);
    
    const intensityBonuses: Record<string, number> = { "S": 2.0, "A": 1.5, "B": 1.0, "C": 0.5, "D": 0.1 };
    const xpMultiplier = (1 + (userLevel * 0.05)) * rankMultiplier * (intensityBonuses[rankStr] || 1.0);
    const earned = Math.floor(reps * selectedExercise.xpPerRep * xpMultiplier);
    
    setXpEarned(0);
    setSyncing(true);

    try {
      if (demoMode) {
        let next = gameReducer(state, { type: "COMPLETE_WORKOUT", payload: { xpEarned: earned, exerciseName: selectedExercise.name, reps } });
        for (const quest of state.dailyQuests.filter(quest => !quest.completed && questExerciseType(quest) === selectedExercise.type)) {
          next = gameReducer(next, { type: "UPDATE_QUEST", payload: { questId: quest.id, increment: reps } });
        }
        dispatch({ type: "SET_DATA", payload: next });
        const questReward = Math.max(0, next.user.stats.totalXpEarned - state.user.stats.totalXpEarned - earned);
        setXpEarned(earned + questReward);
        presentSavedReward(next, earned, questReward);
        return;
      }
      const result = await awardXp(state.user.id, earned);
      if (!result) throw new Error("The XP reward could not be saved. Check your connection before starting another workout.");
      setXpEarned(earned);
      let questXp = 0;
      let finalQuests = state.dailyQuests;

      // ── QUEST PROGRESS WRITE-BACK ──────────────────────
      // Map exercise type to quest type, update progress, and fire notifications
      const questsData = await getDailyQuests(state.user.id);
      if (questsData?.quests?.length) {
        const exType = (selectedExercise.type || "").toUpperCase();
        const questTypeMap: Record<string, string[]> = {
          PUSHUP:  ["PUSHUP"],
          SQUAT:   ["SQUAT"],
          SITUP:   ["SITUP"],
          RUNNING: ["RUNNING", "CARDIO"],
        };
        const matchKeys = questTypeMap[exType] || [];
        // Snapshot before loop — used to guard the all-complete notification
        const wasAllComplete = questsData.quests.every((q: any) => q.completed);
        let allCompleteNotified = false;

        for (const q of questsData.quests) {
          if (!q.completed && questExerciseType(q) === exType) {
            const newVal = Math.min(q.target, (q.current || 0) + reps);
            const { data: { session } } = await supabase.auth.getSession();
            const res = await fetch("/api/quests/update", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${session?.access_token ?? ""}`,
              },
              body: JSON.stringify({ questId: q.id, newCurrent: newVal }),
            });
            const result = await res.json().catch(() => null);
            if (res.ok && result?.success) {
              dispatch({type:"SET_DAILY_QUESTS",payload:result.quests});
              finalQuests = gameReducer(state, { type: "SET_DAILY_QUESTS", payload: result.quests }).dailyQuests;
              questXp += Number(result.xpEarned) || 0;
              // Per-quest completion: was incomplete before call, now complete
              const updatedQuest = (result.quests as any[])?.find((rq: any) => rq.id === q.id);
              if (updatedQuest?.completed) {
                dispatch({
                  type: "ADD_NOTIFICATION",
                  payload: {
                    type: "QUEST",
                    title: `${q.name} COMPLETE`,
                    body: "Goal reached. Clear all daily quests to claim the daily reward.",
                    icon: "✅",
                  },
                });
              }
              // All-daily-complete: fires at most once per workout session
              if (result.allCompleted && !wasAllComplete && !allCompleteNotified) {
                allCompleteNotified = true;
                dispatch({
                  type: "ADD_NOTIFICATION",
                  payload: {
                    type: "QUEST",
                    title: "DAILY QUESTS COMPLETE",
                    body: "All missions accomplished. Full XP awarded.",
                    icon: "🏆",
                  },
                });
                // Fire chapter unlock ceremony if server unlocked a new chapter
                if (result.chapter_newly_unlocked && onChapterUnlocked) {
                  pendingChapter.current = result.chapters_unlocked;
                }
              }
            }
          }
        }
      }
      // ──────────────────────────────────────────────────────

      const workoutLogged = await logWorkout({
        userId: state.user.id,
        exerciseName: selectedExercise.name,
        sets: 1,
        reps: reps,
        durationSeconds: seconds,
        xpEarned: earned,
        arVerified: arEnabled
      });

      dispatch({ type: "COMPLETE_WORKOUT", payload: { xpEarned: earned, exerciseName: selectedExercise.name, reps, flawlessReps, intensityRank: rankStr } });
      // Quest rewards may also level the hunter up. Reconcile the cloud totals
      // after every reward instead of showing a second locally computed XP balance.
      const saved = await loadUser(state.user.id);
      if (saved.user && saved.stats) {
        const savedUser = {
          level: saved.user.level, currentXp: saved.user.current_xp,
          xpToNextLevel: Math.floor(1000 * Math.pow(saved.user.level, 1.35)),
          rank: saved.user.hunter_rank, title: saved.user.title,
          stats: { ...state.stats,
            availablePoints: saved.stats.available_stat_points,
            totalXpEarned: saved.stats.total_xp_earned,
            totalWorkouts: Math.max(state.stats.totalWorkouts + 1, saved.stats.total_workouts_completed ?? saved.stats.total_workouts ?? 0),
            intensityRanks: { ...state.stats.intensityRanks, [selectedExercise.name]: rankStr },
          },
        };
        dispatch({ type: "SET_USER", payload: savedUser });
        const after = gameReducer({ ...state, dailyQuests: finalQuests }, { type: "SET_USER", payload: savedUser });
        presentSavedReward(after, earned, questXp);
      } else {
        setSyncError("XP was saved. Reopen hunter status to refresh your level balance.");
      }
      setXpEarned(earned + questXp);
      if (!workoutLogged) setSyncError("XP was saved, but workout history could not be recorded. Please check your connection.");
    } catch (err) {
      console.error("[WorkoutEngine] Sync failed:", err);
      setSyncError(err instanceof Error ? err.message : "Progress could not be saved. Check your connection.");
    } finally {
      setSyncing(false);
      setPhase("complete");
    }
  };

  const startWorkout = async () => {
    if (!selectedExercise) return;
    completingRef.current = false;
    setSyncError("");
    systemAudio?.playDungeon();
    setPhase("active");
    setReps(0);
    setFlawlessReps(0);
    setSeconds(0);
    setIsRunning(true);
    const mechanics = EXERCISE_DB[selectedExercise.type] || EXERCISE_DB["PUSHUP"];
    counterRef.current = new PostureGuard(mechanics);
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    landmarkerRef.current?.close();
    landmarkerRef.current = null;
  };

  useEffect(() => {
    if (arEnabled && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current;
  }, [arEnabled]);

  const toggleAR = async () => {
    if (arLoading) return;
    systemAudio?.playClick();
    if (arEnabled) {
      stopCamera();
      setArEnabled(false);
      setGhostVision(false);
      return;
    }
    setArLoading(true);
    setCameraError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access requires HTTPS or localhost. You can continue with manual reps.");
      const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm");
      landmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task", delegate: "GPU" },
        runningMode: "VIDEO", numPoses: 1
      });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
      if (!mountedRef.current) { stream.getTracks().forEach(track => track.stop()); stopCamera(); return; }
      streamRef.current = stream;
      setArEnabled(true);
    } catch (error) {
      stopCamera();
      if (mountedRef.current) setCameraError(error instanceof Error ? `${error.message} Continue with manual reps.` : "Camera unavailable. Continue with manual reps.");
    } finally {
      if (mountedRef.current) setArLoading(false);
    }
  };

  const activateMonarchVision = () => {
    if (mp >= 10) {
      dispatch({ type: "USE_MANA", payload: 10 });
      setGhostVision(true);
      systemAudio?.playSuccess();
    } else {
      alert("Insufficient Mana.");
    }
  };

  const formatTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const progress = targetReps > 0 ? Math.min(1, reps / targetReps) : 0;
  const circumference = 2 * Math.PI * 54;

  const rankColorMap: Record<string, string> = {
    S: "#F59E0B", A: "#EF4444", B: "#8B5CF6", C: "#06B6D4", D: "#10B981", E: "#94A3B8"
  };
  const rankColor = rankColorMap[intensityRankStr] || "#06B6D4";

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Workout mission" className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/95 backdrop-blur-xl font-exo">
        <div className="training-artwork" aria-hidden="true" style={{ backgroundImage: `url('${trainingArtwork}')` }} />
      <motion.div
        initial={{ scale: 0.9, y: 30 }} animate={{ scale: 1, y: 0 }}
        className="w-full relative overflow-y-auto max-h-[calc(100dvh-2rem)]"
        style={{
          maxWidth: phase === "complete" && receipt ? "38rem" : "28rem",
          background: "rgba(8,5,20,0.95)",
          border: "1px solid rgba(6,182,212,0.2)",
          borderRadius: "24px",
          padding: "32px",
          boxShadow: "0 0 60px rgba(6,182,212,0.15), 0 30px 60px rgba(0,0,0,0.8), inset 0 0 40px rgba(6,182,212,0.03)",
        }}
      >
        {/* Top accent line */}
        <div className="absolute top-0 left-8 right-8 h-[1px]" style={{ background: "linear-gradient(to right, transparent, rgba(6,182,212,0.5), transparent)" }} />
        {/* Corner accents */}
        <div className="absolute top-0 right-0 w-6 h-6" style={{ borderTop: "2px solid rgba(6,182,212,0.5)", borderRight: "2px solid rgba(6,182,212,0.5)", borderTopRightRadius: "24px" }} />
        <div className="absolute bottom-0 left-0 w-6 h-6" style={{ borderBottom: "2px solid rgba(124,58,237,0.4)", borderLeft: "2px solid rgba(124,58,237,0.4)", borderBottomLeftRadius: "24px" }} />

        <div className="flex items-center justify-between mb-8 relative z-10">
          <div>
            <div className="font-mono text-[9px] tracking-[0.4em] uppercase mb-1" style={{ color: "rgba(6,182,212,0.6)" }}>
              SYSTEM RANK: {userRank} CLASS
            </div>
            <h2 className="text-xl font-orbitron font-black text-white tracking-tight uppercase" style={{ textShadow: "0 0 20px rgba(6,182,212,0.4)" }}>
              {phase === "select" ? "SELECT MISSION" : phase === "active" ? "MISSION IN PROGRESS" : syncError ? "SYNC INCOMPLETE" : "MISSION COMPLETE"}
            </h2>
          </div>
          <button
            aria-label="Close workout" disabled={syncing}
            onClick={() => { systemAudio?.playClick(); closeWorkout(); }}
            className="text-slate-500 hover:text-white transition-colors p-2 hover:bg-white/5 rounded-xl"
          >
            <X size={24} />
          </button>
        </div>

        <AnimatePresence mode="wait">
          {phase === "select" && (
            <motion.div key="select" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>

              <div className="flex justify-between items-center mb-4">
                <div className="font-mono text-[9px] text-slate-500 uppercase tracking-widest flex items-center gap-2">
                  <RefreshCw size={12} className={loadingMissions ? "animate-spin" : ""} style={{ color: loadingMissions ? "#06B6D4" : undefined }} />
                  {loadingMissions ? (demoMode ? "Preparing training missions…" : "Generating AI Recommendations...") : "Available Dungeon Missions"}
                </div>
                <div
                  className="font-mono text-[10px] font-black px-2 py-0.5 rounded"
                  style={{ color: "#A855F7", background: "rgba(124,58,237,0.1)", border: "1px solid rgba(124,58,237,0.3)" }}
                >
                  MP: {mp}
                </div>
              </div>

              {missionError && <p role="alert" className="mb-4 text-xs leading-relaxed text-amber-200">{missionError}</p>}
              {workoutTagline && !loadingMissions && (
                <div className="mb-4 font-mono text-[10px] italic text-center px-4" style={{ color: "rgba(6,182,212,0.7)" }}>
                  <TypingText text={workoutTagline} speedMs={28} />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 mb-6">
                {!loadingMissions && exercises.map(ex => {
                  const isSelected = selectedExercise?.id === ex.id;
                  return (
                    <div
                      key={ex.id}
                      role="button"
                      aria-pressed={isSelected}
                      tabIndex={0}
                      onClick={() => { systemAudio?.playClick(); setSelectedExercise(ex); }}
                      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); systemAudio?.playClick(); setSelectedExercise(ex); } }}
                      className="flex items-center gap-4 p-4 text-left transition-all relative overflow-hidden group cursor-pointer"
                      style={{
                        background: isSelected ? "rgba(6,182,212,0.08)" : "rgba(255,255,255,0.02)",
                        border: `1px solid ${isSelected ? "rgba(6,182,212,0.5)" : "rgba(255,255,255,0.05)"}`,
                        borderRadius: "16px",
                        boxShadow: isSelected ? "0 0 20px rgba(6,182,212,0.15), inset 0 0 15px rgba(6,182,212,0.03)" : "none",
                        borderLeft: isSelected ? "3px solid #06B6D4" : "1px solid rgba(255,255,255,0.05)",
                      }}
                    >
                      <span className="text-3xl relative z-10 transition-transform group-hover:scale-110 duration-300">{ex.icon}</span>
                      <div className="flex-1 relative z-10">
                        <div
                          className="font-orbitron font-black text-sm tracking-widest uppercase"
                          style={{ color: isSelected ? "#06B6D4" : "#E2E8F0", textShadow: isSelected ? "0 0 15px rgba(6,182,212,0.5)" : "none" }}
                        >
                          {ex.name}
                        </div>
                        <div className="font-mono text-[9px] text-slate-500 uppercase tracking-widest mt-0.5">{ex.muscle} · +{ex.xpPerRep} XP BASE</div>
                      </div>
                      {isSelected && <Zap size={16} className="animate-pulse relative z-10" style={{ color: "#06B6D4" }} />}
                      {/* Hover shimmer */}
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.02] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                      {/* Guide button */}
                      <button
                        type="button"
                        aria-label="View Exercise Guide"
                        onClick={(e) => {
                          e.stopPropagation();
                          systemAudio?.playClick();
                          if (!demoMode) setGuideExercise(ex);
                        }}
                        className="absolute top-2 right-2 p-2 opacity-40 hover:opacity-100 transition-opacity z-20 rounded-lg hover:bg-white/5"
                        style={{ color: "#06B6D4" }}
                      >
                        <HelpCircle size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Target intensity panel */}
              <div
                className="mb-8 p-5 relative overflow-hidden"
                style={{
                  background: "rgba(124,58,237,0.05)",
                  border: "1px solid rgba(124,58,237,0.15)",
                  borderRadius: "16px",
                }}
              >
                <div className="absolute top-0 right-0 p-3 opacity-5 pointer-events-none"><Target size={56} style={{ color: "#7C3AED" }} /></div>
                <div className="flex justify-between items-end mb-4 relative z-10">
                  <div>
                    <label className="font-mono text-[9px] uppercase tracking-[0.2em] block mb-1" style={{ color: "#7C3AED" }}>Target Intensity</label>
                    <div className="font-mono text-[10px] text-slate-600 uppercase">Scaling Factor: x{rankMultiplier.toFixed(1)}</div>
                  </div>
                  <span className="text-3xl font-orbitron font-black tracking-tighter" style={{ color: "#A855F7", textShadow: "0 0 20px rgba(124,58,237,0.5)" }}>
                    {targetReps} <span className="text-sm text-slate-500">REPS</span>
                  </span>
                </div>
                <input
                  aria-label="Target repetitions" type="range" min={1} max={200} step={1} value={targetReps}
                  onChange={e => { systemAudio?.playClick(); setTargetReps(+e.target.value); }}
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
                  style={{ accentColor: "#7C3AED", background: "rgba(255,255,255,0.08)" }}
                />
              </div>

              {!selectedExercise && (
                <p className="text-center font-mono text-[9px] tracking-[0.2em] uppercase mb-3 animate-pulse" style={{ color: "rgba(6,182,212,0.6)" }}>
                  ↑ SELECT A MISSION ABOVE
                </p>
              )}

              <button
                onClick={startWorkout}
                disabled={!selectedExercise}
                className="w-full py-5 font-orbitron font-black tracking-[0.4em] text-xs transition-all disabled:opacity-30 relative overflow-hidden group"
                style={{
                  background: "linear-gradient(135deg, #06B6D4, #38BDF8)",
                  color: "#030308",
                  borderRadius: "16px",
                  boxShadow: selectedExercise ? "0 8px 30px rgba(6,182,212,0.4), 0 0 0 1px rgba(255,255,255,0.1) inset" : "none",
                }}
              >
                <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
                <span className="relative z-10 uppercase">[ Initialize Protocol ]</span>
              </button>
            </motion.div>
          )}

          {phase === "active" && selectedExercise && (
            <motion.div key="active" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.1 }} className="text-center relative z-10">
              {arEnabled && (
                <div className="absolute inset-0 -m-8 mb-40 overflow-hidden rounded-t-3xl bg-black/80 pointer-events-none">
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover grayscale brightness-75 contrast-125 scale-x-[-1] opacity-60" />
                  {ghostVision && (
                    <svg className="absolute inset-0 w-full h-full pointer-events-none z-20 mix-blend-screen opacity-50 filter drop-shadow-[0_0_10px_rgba(156,39,176,1)]">
                      <line x1="20%" y1="30%" x2="50%" y2="50%" stroke={COLORS.purple} strokeWidth="4" />
                      <line x1="50%" y1="50%" x2="80%" y2="80%" stroke={COLORS.purple} strokeWidth="4" />
                    </svg>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black" />
                </div>
              )}

              {/* Exercise name + posture status */}
              <div className="relative mt-2 mb-6">
                <div className="flex items-center justify-between mb-3">
                  <h3
                    className="font-orbitron font-black text-xl tracking-tight uppercase"
                    style={{ color: "#06B6D4", textShadow: "0 0 20px rgba(6,182,212,0.6)" }}
                  >
                    {selectedExercise.name}
                  </h3>
                  {arEnabled && !ghostVision && (
                    <button
                      onClick={activateMonarchVision}
                      className="font-mono text-[10px] px-3 py-1 rounded-lg border flex items-center gap-1 transition-all"
                      style={{ color: "#A855F7", background: "rgba(124,58,237,0.1)", borderColor: "rgba(124,58,237,0.4)" }}
                    >
                      <Eye size={12} /> MONARCH (10 MP)
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-center gap-6">
                  <div className="font-mono text-[11px] font-bold tracking-[0.2em] text-white">{formatTime(seconds)}</div>
                  <div
                    className="font-mono text-[10px] font-black tracking-[0.2em] px-3 py-1 rounded"
                    style={{
                      color: warnings.length > 0 ? "#EF4444" : "#10B981",
                      background: warnings.length > 0 ? "rgba(239,68,68,0.1)" : "rgba(16,185,129,0.1)",
                      border: `1px solid ${warnings.length > 0 ? "rgba(239,68,68,0.3)" : "rgba(16,185,129,0.3)"}`,
                    }}
                  >
                    {!arEnabled ? "MANUAL REP LOG" : warnings.length > 0 ? "⚠ POSTURE WARN" : "CAMERA TRACKING"}
                  </div>
                </div>
              </div>

              {/* DRAMATIC REP COUNTER with progress ring */}
              <div className="relative w-52 h-52 mx-auto mb-6">
                {/* Outer glow ring */}
                <div
                  className="absolute inset-0 rounded-full"
                  style={{
                    boxShadow: `0 0 40px rgba(6,182,212,${0.1 + progress * 0.4}), 0 0 80px rgba(6,182,212,${0.05 + progress * 0.2})`,
                    borderRadius: "50%",
                  }}
                />
                {/* SVG progress arc */}
                <svg className="w-full h-full -rotate-90" style={{ filter: "drop-shadow(0 0 20px rgba(6,182,212,0.5))" }} viewBox="0 0 120 120">
                  {/* Background track */}
                  <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="5" />
                  {/* Secondary dim track */}
                  <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(6,182,212,0.1)" strokeWidth="8" />
                  {/* Progress fill */}
                  <motion.circle
                    cx="60" cy="60" r="54" fill="none"
                    stroke="url(#repGradient)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - progress)}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                  />
                  <defs>
                    <linearGradient id="repGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#06B6D4" />
                      <stop offset="100%" stopColor="#7C3AED" />
                    </linearGradient>
                  </defs>
                </svg>
                {/* Rep number — dramatic and glowing */}
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <motion.div
                    key={reps}
                    initial={{ scale: 1.35, opacity: 0.5 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 400, damping: 20 }}
                    className="font-orbitron font-black leading-none"
                    style={{
                      fontSize: "4rem",
                      color: "#E2E8F0",
                      textShadow: "0 0 30px rgba(6,182,212,0.8), 0 0 60px rgba(6,182,212,0.4)",
                    }}
                  >
                    {reps}
                  </motion.div>
                  <div className="font-mono text-[9px] text-slate-600 uppercase tracking-[0.3em] font-black mt-1">
                    / {targetReps}
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex gap-3 mb-4">
                <button
                  onClick={() => { systemAudio?.playClick(); setIsRunning(r => !r); }}
                  className="flex-1 py-4 rounded-xl flex items-center justify-center gap-2 font-orbitron font-black text-[10px] tracking-widest transition-all"
                  style={{
                    background: "rgba(124,58,237,0.1)",
                    border: "1px solid rgba(124,58,237,0.35)",
                    color: "#A855F7",
                    boxShadow: "0 0 15px rgba(124,58,237,0.1)",
                  }}
                >
                  {isRunning ? <Pause size={15} /> : <Play size={15} />}
                  {isRunning ? "PAUSE" : "RESUME"}
                </button>
                <button
                  onClick={() => { systemAudio?.playClick(); setReps(r => Math.min(targetReps, r + 1)); }}
                  disabled={!isRunning || arEnabled || syncing}
                  className="flex-1 py-4 rounded-xl font-orbitron font-black text-xs tracking-[0.3em] disabled:opacity-40 transition-all active:scale-95 relative overflow-hidden group"
                  style={{
                    background: "linear-gradient(135deg, #06B6D4, #38BDF8)",
                    color: "#030308",
                    boxShadow: "0 4px 25px rgba(6,182,212,0.5)",
                    fontSize: "1.1rem",
                  }}
                >
                  <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-500 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
                  <span className="relative z-10">＋ REP</span>
                </button>
              </div>

              {/* AR Camera toggle */}
              <div className="flex items-center justify-center gap-3 mt-3">
                <button
                  onClick={toggleAR}
                  disabled={arLoading || syncing || demoMode}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl font-mono text-[9px] font-black tracking-[0.3em] uppercase transition-all"
                  style={{
                    color: arEnabled ? "#10B981" : "#94A3B8",
                    background: arEnabled ? "rgba(16,185,129,0.1)" : "rgba(255,255,255,0.03)",
                    border: `1px solid ${arEnabled ? "rgba(16,185,129,0.3)" : "rgba(255,255,255,0.08)"}`,
                  }}
                >
                  {arLoading
                    ? <><Loader2 size={12} className="animate-spin" /> LOADING AR</>
                    : arEnabled
                    ? <><Camera size={12} /> AR ACTIVE</>
                    : <><CameraOff size={12} /> {demoMode ? "MANUAL DEMO MODE" : "ENABLE AR"}</>
                  }
                </button>
              </div>
              {cameraError && <p role="alert" className="mt-3 text-xs text-amber-200 leading-relaxed">{cameraError}</p>}
              {syncing && <p role="status" className="mt-3 text-xs text-cyan-200">Saving your workout…</p>}
              <div className="font-mono text-[10px] text-slate-400 text-center tracking-wider uppercase mt-3">
                SPACE BAR = +1 REP · TAP BUTTON ABOVE
              </div>
            </motion.div>
          )}

          {phase === "complete" && receipt && (
            <motion.div key="progression" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {syncError && <p role="alert" className="mb-5 text-sm text-amber-200">{syncError}</p>}
              <ProgressionSequence receipt={receipt} exercise={selectedExercise?.name || "Workout"} reps={reps} demoMode={demoMode} onClose={closeWorkout} />
            </motion.div>
          )}
          {phase === "complete" && !receipt && (
            <motion.div key="complete" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="text-center py-4">
              {/* Flash effect on mount */}
              <motion.div
                initial={{ opacity: 0.8 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.8 }}
                className="absolute inset-0 rounded-3xl pointer-events-none"
                style={{ background: "rgba(6,182,212,0.15)" }}
              />
              <div
                className="text-7xl mb-6 animate-pulse"
                style={{ filter: "drop-shadow(0 0 30px rgba(6,182,212,0.8))" }}
              >
                🏆
              </div>
              <h2
                className="font-orbitron font-black text-2xl mb-1 tracking-tight uppercase"
                style={{ color: "#06B6D4", textShadow: "0 0 30px rgba(6,182,212,0.6)" }}
              >
                {syncError ? "WORKOUT FINISHED" : "MISSION CLEARED"}
              </h2>
              <div
                className="font-mono text-[10px] font-bold tracking-[0.2em] mb-6 px-4 py-1.5 inline-block rounded"
                style={{
                  color: rankColor,
                  background: `${rankColor}15`,
                  border: `1px solid ${rankColor}40`,
                  boxShadow: `0 0 12px ${rankColor}30`,
                }}
              >
                {arEnabled ? `INTENSITY RANK: [ ${intensityRankStr} ]` : "MANUAL WORKOUT · SELF-REPORTED"}
              </div>

              {syncError && <p role="alert" className="text-sm leading-relaxed text-amber-200 mb-5">{syncError}</p>}
              {demoMode && <p className="text-xs text-slate-400 mb-5">Demo progress is stored on this device.</p>}
              <div className="grid grid-cols-3 gap-3 mb-8">
                {[
                  { label: "REPS", value: reps, color: "#06B6D4" },
                  { label: "FLAWLESS", value: flawlessReps, color: "#A855F7" },
                  { label: "XP REWARD", value: `+${xpEarned}`, color: "#F59E0B" },
                ].map(stat => (
                  <div
                    key={stat.label}
                    className="p-4 flex flex-col items-center"
                    style={{
                      background: `${stat.color}08`,
                      border: `1px solid ${stat.color}20`,
                      borderRadius: "16px",
                      boxShadow: `inset 0 0 15px ${stat.color}05`,
                    }}
                  >
                    <div
                      className="font-orbitron font-black text-xl mb-1 tracking-tight"
                      style={{ color: stat.color, textShadow: `0 0 15px ${stat.color}50` }}
                    >
                      {stat.value}
                    </div>
                    <div className="font-mono text-[7px] text-slate-600 uppercase tracking-widest font-black">{stat.label}</div>
                  </div>
                ))}
              </div>

              <button
                onClick={() => { systemAudio?.playClick(); closeWorkout(); }}
                className="w-full py-4 font-orbitron font-black tracking-[0.5em] text-xs relative overflow-hidden group"
                style={{
                  background: "linear-gradient(135deg, #06B6D4, #38BDF8)",
                  color: "#030308",
                  borderRadius: "16px",
                  boxShadow: "0 4px 30px rgba(6,182,212,0.4)",
                }}
              >
                <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
                <span className="relative z-10 uppercase">Return to hunter status</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Exercise Guide Modal */}
      <AnimatePresence>
        {guideExercise && !demoMode && (
          <ExerciseGuideModal
            exercise={{
              id: guideExercise.id,
              name: guideExercise.name,
              description: guideExercise.description,
            }}
            userId={userId}
            currentMana={mp}
            onClose={() => setGuideExercise(null)}
            onManaSpent={() => dispatch({ type: "USE_MANA", payload: 1 })}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
