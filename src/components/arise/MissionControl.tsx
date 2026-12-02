"use client";

import { ArrowUpRight, Check, Flame, Trophy, Target } from "lucide-react";
import type { DailyQuest, GameState } from "@/lib/gameReducer";
import { nextRankInfo, type HunterRank } from "@/lib/game/xpEngine";
import { nextWorkoutQuest, questProgress, questUnitLabel } from "./missionProgress";
import styles from "./MissionControl.module.css";

interface Props { state: GameState; onTrain: (quest?: DailyQuest) => void; onQuests: () => void; onTrial: () => void; }
export default function MissionControl({ state, onTrain, onQuests, onTrial }: Props) {
  const { user, dailyQuests, stats } = state;
  const next = nextWorkoutQuest(dailyQuests);
  const complete = dailyQuests.filter(q => q.completed).length;
  const info = nextRankInfo(user.rank as HunterRank);
  const totalXp = stats.totalXpEarned ?? 0;
  const ready = !!info.nextRank && user.level >= info.levelThreshold && totalXp >= info.xpThreshold;
  const allDone = dailyQuests.length > 0 && complete === dailyQuests.length;
  return <section className={styles.control} aria-label="Hunter mission control">
    <div className={styles.art} role="img" aria-label="Sung Jinwoo, official Solo Leveling ARISE character artwork" />
    <div className={styles.content}>
      <div className={styles.chapter}><span>Daily quest</span><span>Hunter level {user.level}</span></div>
      <h2>{ready ? "Prove your rank." : allDone ? "Quest complete." : "Prepare for\nthe next gate."}</h2>
      <p className={styles.description}>{ready ? `The ${info.nextRank}-rank trial is open. Your next license is earned in the field.` : allDone ? "Your daily training is done. Recover now, or choose another mission." : "A hunter's strength is earned. Start with the next mission on your list."}</p>
      <div className={styles.actions}>
        <button className={styles.primary} onClick={() => ready ? onTrial() : onTrain(next)}>{ready ? <Trophy size={18} /> : <Target size={18} />}{ready ? "Enter rank trial" : next ? `Train ${next.name}` : "Start a workout"}<ArrowUpRight size={17} /></button>
        <button className={styles.secondary} onClick={onQuests}>View daily quests</button>
      </div>
      <div className={styles.metrics}><span><Flame size={15} /><strong>{stats.currentStreak ?? 0}</strong> day streak</span><span><Check size={15} /><strong>{complete}/{dailyQuests.length}</strong> quests cleared</span></div>
    </div>
    <div className={styles.license}><span>Hunter license</span><strong>{user.rank}</strong><span>{user.jobClass === "NONE" ? "Unawakened" : user.jobClass.toLowerCase()}</span></div>
    <div className={styles.footer}>
      <div className={styles.objective}><span>{next ? "Current objective" : "Daily progress"}</span><strong>{next ? next.name : `${complete} quests cleared`}</strong></div>
      {next && <div className={styles.questMeter}><div><span>{next.current || 0} / {next.target} {questUnitLabel(next)}</span><strong>+{next.xp} XP</strong></div><div className={styles.progress} role="progressbar" aria-label={`${next.name} quest progress`} aria-valuenow={questProgress(next)} aria-valuemin={0} aria-valuemax={100}><div style={{width:`${questProgress(next)}%`}} /></div></div>}
      <div className={styles.nextRank}><span>{info.nextRank ? `Next license: ${info.nextRank} rank` : "Highest rank reached"}</span><strong>{info.nextRank ? ready ? "Trial available" : `Level ${user.level}/${info.levelThreshold} · ${totalXp.toLocaleString()}/${info.xpThreshold.toLocaleString()} XP` : "Keep training."}</strong></div>
    </div>
  </section>;
}
