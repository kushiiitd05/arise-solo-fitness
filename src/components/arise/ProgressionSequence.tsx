"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Check, Volume2, VolumeX } from "lucide-react";
import { getSystemSoundsEnabled, setSystemSoundsEnabled, subscribeSystemSounds, systemAudio } from "@/lib/audio";
import type { ProgressionReceipt } from "@/lib/game/progressionReceipt";
import styles from "./ProgressionSequence.module.css";

/** Presentation only: every number comes from an already committed reward. */
export default function ProgressionSequence({ receipt, exercise, reps, demoMode, onClose }: {
  receipt: ProgressionReceipt; exercise: string; reps: number; demoMode: boolean; onClose: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const [step, setStep] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const sound = useSyncExternalStore(subscribeSystemSounds, getSystemSoundsEnabled, () => true);
  const played = useRef(false);
  const milestonePlayed = useRef(false);
  const finished = !!reducedMotion || skipped || step >= receipt.fills.length;
  const bar = finished ? null : receipt.fills[step];
  const shownLevel = bar?.level ?? receipt.after.level;
  const shownXp = bar?.toXp ?? receipt.after.currentXp;
  const required = bar?.required ?? Math.floor(1000 * Math.pow(receipt.after.level, 1.35));

  useEffect(() => {
    if (played.current) return;
    played.current = true;
    systemAudio?.playSuccess();
  }, []);
  useEffect(() => {
    if (!finished || !receipt.levelsGained || milestonePlayed.current) return;
    milestonePlayed.current = true;
    systemAudio?.playLevelUp();
  }, [finished, receipt.levelsGained]);
  useEffect(() => {
    if (finished || !bar) return;
    // A deterministic presentation clock also works in background tabs. It never awards XP.
    const timer = setTimeout(() => setStep(index => index + 1), 850);
    return () => clearTimeout(timer);
  }, [bar, finished]);

  return <section className={styles.result} aria-label="Saved workout result">
    <div className={styles.topline}><span><Check size={15} />{demoMode ? "Saved to this demo" : "Progress saved"}</span><button role="switch" aria-label="System sounds" aria-checked={sound} onClick={() => setSystemSoundsEnabled(!sound)}>{sound ? <Volume2 size={18} /> : <VolumeX size={18} />}<span>Sound {sound ? "on" : "off"}</span></button></div>
    <div className={styles.title}><p>{exercise} · {reps} {reps === 1 ? "rep" : "reps"}</p><h2>MISSION CLEARED</h2><span>Every session leaves a mark.</span></div>
    <div className={styles.reward}><span>XP earned</span><strong>+{receipt.xpEarned.toLocaleString()}</strong><div><span>Workout <b>+{receipt.workoutXp}</b></span>{receipt.questXp > 0 && <span>Daily quests <b>+{receipt.questXp}</b></span>}</div></div>
    <div className={styles.progress}>
      <div className={styles.level}><span>Hunter level <strong>{shownLevel}</strong></span><span>{shownXp.toLocaleString()} / {required.toLocaleString()} XP</span></div>
      <div className={styles.track} role="progressbar" aria-label="Saved level XP" aria-valuemin={0} aria-valuemax={required} aria-valuenow={shownXp}>
        <motion.div key={bar ? step : "saved"} initial={bar ? { width: `${bar.fromXp / required * 100}%` } : false} animate={{ width: `${shownXp / required * 100}%` }} transition={{ duration: reducedMotion || finished ? 0 : 0.65, ease: "easeOut" }} />
      </div>
      <div className={styles.progressCaption}><span>{finished ? "Saved balance" : "Adding your reward…"}</span>{!finished && <button onClick={() => setSkipped(true)}>Skip animation</button>}</div>
    </div>
    <motion.div key={finished ? "milestones" : "transfer"} className={styles.milestone} aria-live="polite" aria-atomic="true" initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.25 }}>
      {finished ? <>
        {receipt.levelsGained > 0 ? <><span className={styles.levelUp}>LEVEL UP</span><h3>Level {receipt.before.level} <ArrowUpRight size={23} /> {receipt.after.level}</h3><p>+{receipt.statPointsGained} stat points available to allocate.</p></> : <><h3>One session stronger.</h3><p>{required - receipt.after.currentXp} XP to level {receipt.after.level + 1}.</p></>}
        {receipt.dailyCleared && <p className={styles.bonus}>Daily quests cleared. Reward included above.</p>}
        {receipt.newTrialRank && <p className={styles.bonus}>Rank {receipt.newTrialRank} trial is now available from hunter status.</p>}
        {receipt.chaptersGained > 0 && <p className={styles.bonus}>New training chapter unlocked.</p>}
        {receipt.omittedLevels > 0 && <p>{receipt.omittedLevels} intermediate level animations condensed.</p>}
      </> : <><span className={styles.levelUp}>PROGRESSION</span><h3>Your work is adding up.</h3><p>The final balance is already saved. You can return at any time.</p></>}
    </motion.div>
    <button className={styles.return} onClick={onClose}>Return to hunter status <ArrowUpRight size={19} /></button>
  </section>;
}
