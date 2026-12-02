"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Flame, Users, Swords, Lock, AlertTriangle, Trophy } from "lucide-react";
import { getRaidStatus, spawnDailyBoss, subscribeToBossUpdates, awardRaidReward } from "@/lib/services/bossService";
import type { RaidClaimable, RaidReward, RaidStatus, WorldBoss } from "@/lib/services/bossService";
import { BOSS_ROSTER } from "@/lib/data/bossRoster";
import type { GameState } from "@/lib/gameReducer";
import { generateBossBlurb } from '@/lib/ai/prompts/bossPrompt';
import { aiCache } from '@/lib/ai/sessionCache';
import { TypingText } from '@/components/system/TypingText';

interface BossEventProps {
  state: GameState;
  dispatch: React.Dispatch<any>;
  onChapterUnlocked?: (newCount: number) => void;
  /** The claim changed tokens or rewards held outside this component. */
  onRewardClaimed?: () => void;
}

const RAID_MIN_LEVEL = 10;

interface FloatingDmg {
  id: number;
  value: number;
  x: number;
}

// ──────────────────── LEVEL GATE ─────────────────────────
function LockedGate({ level }: { level: number }) {
  const progress = Math.min(100, (level / 10) * 100);
  return (
    <div className="glass p-6 rounded-2xl border-red-900/40 bg-red-900/5 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(239,68,68,0.08),transparent_70%)]" />
      <div className="relative z-10 text-center">
        <motion.div
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-900/30 border-2 border-red-600/50 flex items-center justify-center shadow-[0_0_30px_rgba(239,68,68,0.3)]"
        >
          <Lock size={28} className="text-red-500" />
        </motion.div>
        <div className="text-[10px] font-bold text-red-500 uppercase tracking-[0.4em] mb-1 flex items-center justify-center gap-2">
          <AlertTriangle size={12} /> DUNGEON SEALED
        </div>
        <h3 className="text-lg font-orbitron font-black text-foreground tracking-widest uppercase mb-1">
          WORLD BOSS RAIDS
        </h3>
        <p className="text-[11px] font-mono text-muted-foreground mb-5">
          REACH <span className="text-red-400 font-bold">LEVEL 10</span> TO UNLOCK RAIDS
        </p>
        <div className="space-y-2">
          <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
            <span>LV {level}</span>
            <span>LV 10 REQUIRED</span>
          </div>
          <div className="h-2 bg-black/60 rounded-full overflow-hidden border border-red-900/30">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 1, ease: "easeOut" }}
              className="h-full bg-gradient-to-r from-red-900 to-red-500 rounded-full"
            />
          </div>
          <p className="text-[9px] font-mono text-muted-foreground/50">
            {10 - level} more levels until access is granted
          </p>
        </div>
      </div>
    </div>
  );
}

// ──────────────────── MAIN COMPONENT ─────────────────────
export default function BossEvent({ state, dispatch, onChapterUnlocked, onRewardClaimed }: BossEventProps) {
  const [boss, setBoss] = useState<WorldBoss | null>(null);
  const [status, setStatus] = useState<RaidStatus | null>(null);
  const [timeStr, setTimeStr] = useState("");
  const [floatingDmgs, setFloatingDmgs] = useState<FloatingDmg[]>([]);
  const [victory, setVictory] = useState<{ name: string; reward: RaidReward } | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [hpShake, setHpShake] = useState(false);
  const [aiBlurb, setAiBlurb] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const hpRef = useRef<number | null>(null);

  const userLevel = state?.user?.level || 1;
  const userId = state?.user?.id || "";
  const canRaid = userLevel >= RAID_MIN_LEVEL;
  const showVictory = victory !== null;

  const spawnFloatingDmg = (dmg: number) => {
    const id = Date.now();
    const x = 30 + Math.random() * 40;
    setFloatingDmgs(prev => [...prev, { id, value: dmg, x }]);
    setTimeout(() => setFloatingDmgs(prev => prev.filter(d => d.id !== id)), 1500);
  };

  // Open today's raid (level 10+) and load this hunter's standing.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      if (canRaid) await spawnDailyBoss();
      const next = await getRaidStatus();
      if (cancelled || !next) return;
      setStatus(next);
      setBoss(next.boss);
      hpRef.current = next.boss?.current_hp ?? null;
    })();
    return () => { cancelled = true; };
  }, [userId, canRaid, refreshKey]);

  // Live HP from every raider's saved workouts.
  const bossId = boss?.id;
  useEffect(() => {
    if (!bossId) return;
    const sub = subscribeToBossUpdates(bossId, (payload) => {
      const prevHp = hpRef.current;
      const nextHp = payload.current_hp;
      if (typeof nextHp === "number" && prevHp !== null) {
        if (nextHp < prevHp) {
          spawnFloatingDmg(prevHp - nextHp);
          setHpShake(true);
          setTimeout(() => setHpShake(false), 600);
        }
        hpRef.current = nextHp;
        // The boss fell: reload so this hunter's claim appears.
        if (nextHp <= 0) setRefreshKey(key => key + 1);
      }
      setBoss((prev) => (prev ? { ...prev, ...payload } : prev));
    });
    return () => { sub?.unsubscribe?.(); };
  }, [bossId]);

  // Countdown timer
  useEffect(() => {
    if (!boss) return;
    const tick = () => {
      const diff = new Date(boss.expires_at).getTime() - Date.now();
      if (diff <= 0) { setTimeStr("EXPIRED"); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setTimeStr(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [boss]);

  // AI personality blurb — fires once when boss loads, cached per boss.id
  useEffect(() => {
    if (!boss) return;
    const bossTemplate = BOSS_ROSTER.find(b => b.name === boss.name);
    const bossRank = bossTemplate?.rank ?? 'S';
    const playerRank = state?.user?.rank ?? 'E';
    const cacheKey = `boss:${boss.id}`;

    if (aiCache.has(cacheKey)) {
      setAiBlurb(aiCache.get(cacheKey));
      return;
    }

    generateBossBlurb(boss.name, bossRank, playerRank).then((blurb) => {
      if (blurb) {
        aiCache.set(cacheKey, blurb);
        setAiBlurb(blurb);
      }
      // null = Ollama unavailable — aiBlurb stays null, nothing renders
    });
  }, [boss?.id]); // dep: boss.id only — stable, prevents re-fire on HP updates

  const burstCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!showVictory) return;
    const canvas = burstCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    interface Particle {
      x: number; y: number;
      vx: number; vy: number;
      radius: number;
      alpha: number;
      color: string;
    }

    const BURST_COLORS = ['#ef4444', '#f97316', '#fbbf24', '#ff6666', '#ffffff'];
    const particles: Particle[] = [];
    for (let i = 0; i < 150; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 10;
      particles.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        radius: 2 + Math.random() * 5,
        alpha: 1,
        color: BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)],
      });
    }

    let startTime = performance.now();
    let animId: number;

    function draw() {
      const elapsed = (performance.now() - startTime) / 1000;
      if (elapsed > 3) {
        cancelAnimationFrame(animId);
        ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
        return;
      }
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height);

      // Expanding ring
      const ringAlpha = Math.max(0, 1 - elapsed * 1.2);
      if (ringAlpha > 0) {
        ctx!.beginPath();
        ctx!.arc(cx, cy, elapsed * 500, 0, Math.PI * 2);
        ctx!.strokeStyle = '#ef4444';
        ctx!.globalAlpha = ringAlpha * 0.5;
        ctx!.lineWidth = 4 * ringAlpha;
        ctx!.shadowColor = '#ef4444';
        ctx!.shadowBlur = 30;
        ctx!.stroke();
        ctx!.shadowBlur = 0;
        ctx!.globalAlpha = 1;
      }

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.2;
        p.alpha = Math.max(0, 1 - elapsed / 3);
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, Math.max(0.1, p.radius * (1 - elapsed / 4)), 0, Math.PI * 2);
        ctx!.fillStyle = p.color;
        ctx!.globalAlpha = p.alpha;
        ctx!.shadowColor = p.color;
        ctx!.shadowBlur = 6;
        ctx!.fill();
        ctx!.shadowBlur = 0;
      }
      ctx!.globalAlpha = 1;
      animId = requestAnimationFrame(draw);
    }

    draw();
    return () => cancelAnimationFrame(animId);
  }, [showVictory]);

  const handleClaim = async (raid: RaidClaimable) => {
    if (claiming) return;
    setClaiming(true);
    setClaimError(null);
    const reward = await awardRaidReward(userId, raid.bossId);
    setClaiming(false);
    if (!reward) {
      setClaimError("The reward could not be claimed. Try again in a moment.");
      return;
    }
    setStatus(prev => prev ? { ...prev, claimable: prev.claimable.filter(c => c.bossId !== raid.bossId) } : prev);
    onRewardClaimed?.();
    if (reward.alreadyClaimed) return;
    setVictory({ name: raid.name, reward });
    if (Number.isSafeInteger(reward.newLevel)) {
      dispatch({ type: "SET_USER", payload: {
        level: reward.newLevel, currentXp: Number(reward.newXp), xpToNextLevel: Number(reward.xpToNextLevel),
        stats: { totalXpEarned: Number(reward.totalXpEarned), availablePoints: Number(reward.availableStatPoints) },
      } });
    }
    if (reward.chapter_newly_unlocked && onChapterUnlocked) onChapterUnlocked(reward.chapters_unlocked);
    dispatch({
      type: "ADD_NOTIFICATION",
      payload: {
        type: "LEVELUP",
        title: "RAID REWARD CLAIMED",
        body: `${raid.name} has fallen. +${reward.xpEarned.toLocaleString()} XP and 1 extraction token.`,
        icon: "🏆",
      }
    });
  };

  const claimable = status?.claimable ?? [];
  if (!boss && claimable.length === 0 && !victory) return null;
  if (!canRaid) return boss ? <LockedGate level={userLevel} /> : null;

  const hpPct = boss ? Math.max(0, Math.min(100, (boss.current_hp / boss.max_hp) * 100)) : 0;
  const hpColor = hpPct > 50 ? "from-red-600 to-orange-500" : hpPct > 25 ? "from-red-700 to-red-500" : "from-red-900 to-red-700";

  return (
    <>
      {/* Victory screen — XP shown is the server's claim result */}
      <AnimatePresence>
        {victory && (
          <>
          <canvas
            ref={burstCanvasRef}
            className="fixed inset-0 pointer-events-none"
            style={{ zIndex: 54 }}
          />
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[55] bg-black/95 backdrop-blur-xl flex items-center justify-center">
            <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 20 }} className="text-center p-8">
              <motion.div animate={{ rotate: [0, -5, 5, 0], scale: [1, 1.1, 1] }}
                transition={{ duration: 0.5, repeat: 3 }} className="text-8xl mb-6">🏆</motion.div>
              <h2 className="text-3xl font-orbitron font-black text-yellow-400 mb-2 tracking-widest uppercase drop-shadow-[0_0_20px_rgba(250,204,21,0.8)]">
                BOSS DEFEATED
              </h2>
              <p className="font-orbitron text-lg text-foreground mb-1">{victory.name}</p>
              <p className="text-[11px] font-mono text-muted-foreground mb-6">EVERY RAIDER CLAIMS THEIR OWN REWARD</p>
              <div className="glass border border-yellow-400/30 rounded-2xl px-8 py-4 mb-8 inline-block bg-yellow-400/5">
                <div className="text-[10px] font-mono text-yellow-500 uppercase tracking-widest mb-1">RAID REWARD</div>
                <div className="text-3xl font-orbitron font-black text-yellow-400">+{victory.reward.xpEarned.toLocaleString()} XP</div>
                <div className="text-[10px] font-mono text-yellow-500/80 mt-1">+1 EXTRACTION TOKEN · {victory.reward.extraction_tokens} HELD</div>
              </div>
              <br />
              <button onClick={() => setVictory(null)}
                className="font-orbitron font-black text-xs tracking-widest text-muted-foreground hover:text-white transition-colors border border-white/10 px-6 py-3 rounded-xl">
                CLOSE
              </button>
            </motion.div>
          </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Defeated raids this hunter can still claim */}
      {claimable.map(raid => (
        <div key={raid.bossId} className="glass p-5 mb-4 rounded-2xl border border-yellow-400/30 bg-yellow-400/5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div>
            <div className="text-[9px] font-bold text-yellow-500 uppercase tracking-[0.3em] mb-1 flex items-center gap-2"><Trophy size={12} /> RAID CLEARED</div>
            <p className="font-orbitron font-black text-foreground">{raid.name}</p>
            <p className="text-[10px] font-mono text-muted-foreground">You dealt {raid.damageDealt.toLocaleString()} damage · reward {raid.xpReward.toLocaleString()} XP + 1 token</p>
          </div>
          <button onClick={() => handleClaim(raid)} disabled={claiming}
            className="px-6 py-3 rounded-xl font-orbitron font-black text-xs tracking-widest uppercase bg-yellow-400 text-black disabled:opacity-50">
            {claiming ? "CLAIMING..." : "CLAIM REWARD"}
          </button>
        </div>
      ))}
      {claimError && <p role="alert" className="mb-4 text-[11px] font-mono text-red-400">{claimError}</p>}

      {boss && (<>
      {/* Main boss card */}
      <div className="glass p-6 rounded-2xl border-red-900/30 bg-red-900/5 relative overflow-hidden">
        {/* Background glow */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(239,68,68,0.1),transparent_60%)] pointer-events-none" />
        <div className="absolute top-0 right-0 p-4 text-red-800 pointer-events-none">
          <Flame size={56} opacity={0.2} />
        </div>

        {/* Floating damage numbers */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
          <AnimatePresence>
            {floatingDmgs.map(d => (
              <motion.div key={d.id}
                initial={{ opacity: 1, y: 0, scale: 1.2 }}
                animate={{ opacity: 0, y: -70, scale: 0.9 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.2, ease: "easeOut" }}
                style={{ left: `${d.x}%`, position: "absolute", top: "40%" }}
                className="font-orbitron font-black text-red-400 text-xl drop-shadow-[0_0_10px_rgba(239,68,68,0.8)]"
              >
                -{d.value.toLocaleString()} DMG
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <div className="relative z-10">
          {/* Header */}
          <div className="flex justify-between items-start mb-5">
            <div>
              <div className="text-[9px] font-bold text-red-400 uppercase tracking-[0.3em] mb-1 flex items-center gap-2">
                <span className="w-2 h-2 bg-red-500 rounded-full animate-ping" /> WORLD BOSS EVENT
              </div>
              <h3 className="text-xl font-orbitron font-black tracking-widest uppercase"
                style={{ color: "#ff4444", textShadow: "0 0 20px rgba(239,68,68,0.6)" }}>
                {boss.name}
              </h3>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-[9px] font-mono text-red-500 bg-red-900/30 border border-red-800/50 px-2 py-0.5 rounded tracking-widest">
                  {BOSS_ROSTER.find(b => b.name === boss.name)?.rank || "S"}-RANK BOSS
                </span>
                <span className="text-[9px] font-mono text-muted-foreground flex items-center gap-1">
                  <Users size={10} /> {boss.participants.toLocaleString()} raiders
                </span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[9px] font-mono text-muted-foreground mb-1 uppercase tracking-widest">TIME LEFT</div>
              <div className="text-sm font-orbitron font-bold text-red-400">{timeStr}</div>
            </div>
          </div>

          {/* HP section */}
          <div className="mb-5">
            <div className="flex justify-between text-[10px] font-mono mb-2">
              <span className="text-red-400 font-bold">
                {Math.floor(boss.current_hp).toLocaleString()} / {boss.max_hp.toLocaleString()} HP
              </span>
              <span className="text-muted-foreground">{hpPct.toFixed(1)}%</span>
            </div>
            <motion.div
              animate={hpShake ? { x: [-4, 4, -4, 4, 0] } : { x: 0 }}
              transition={{ duration: 0.4 }}
              className="h-3 bg-black/70 rounded-full overflow-hidden border border-red-900/40"
            >
              <motion.div
                initial={false}
                animate={{ width: `${hpPct}%` }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className={`h-full bg-gradient-to-r ${hpColor} rounded-full shadow-[0_0_15px_rgba(239,68,68,0.5)]`}
              />
            </motion.div>
          </div>

          {/* Abilities flavor text */}
          <div className="flex gap-2 mb-5 flex-wrap">
            {(BOSS_ROSTER.find(b => b.name === boss.name)?.abilities || ["Overwhelming Presence"]).map(ability => (
              <span key={ability} className="text-[8px] font-mono text-red-500/70 bg-red-900/20 border border-red-900/30 px-2 py-0.5 rounded-full">
                ⚡ {ability}
              </span>
            ))}
          </div>

          {/* AI personality flavor blurb — additive, shows only when Ollama responds */}
          {aiBlurb && (
            <div className="mt-3 mb-5 text-[10px] font-mono text-red-300/80 italic border-t border-red-900/20 pt-3">
              <TypingText text={aiBlurb} speedMs={22} />
            </div>
          )}

          {/* Damage comes from saved workouts — no extra exercise is asked for here */}
          <div className="rounded-xl border border-red-900/40 bg-black/30 p-4 flex items-start gap-3">
            <Swords size={16} className="text-red-400 mt-0.5 shrink-0" />
            <div className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              <p className="text-red-300 font-bold mb-1">YOUR DAMAGE: {(status?.myDamage ?? 0).toLocaleString()}</p>
              <p>
                Every workout you save strikes this boss: {status?.damagePerXp ?? 5} damage per XP earned,
                up to {(status?.maxSessionDamage ?? 2500).toLocaleString()} per session. Train as planned — there is no extra set to do here.
                Everyone who deals damage claims the reward once the boss falls.
              </p>
            </div>
          </div>
        </div>
      </div>
      </>)}
    </>
  );

}
