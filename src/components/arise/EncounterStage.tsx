"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { systemAudio } from "@/lib/audio";
import { deriveEncounter, encounterAnnouncement, type Encounter, type EncounterInput } from "@/lib/game/encounter";
import styles from "./EncounterStage.module.css";

export type SaveStatus = "idle" | "saving" | "saved" | "failed";

/** Length of one lunge, slash and recoil. Work logged inside it joins that strike. */
export const STRIKE_MS = 250;
export const MAX_DAMAGE_NUMBERS = 3;
const NUMBER_MS = 700;

interface Props extends EncounterInput {
  hunterArt: string;
  /** The set is closed; no further strikes will arrive. */
  ended: boolean;
  save: SaveStatus;
}

interface DamageNumber { readonly id: number; readonly amount: number; }

/** Plays a strike for each newly accepted hit. Purely cosmetic: it saves and awards nothing. */
function useStrikes({ hits, damage, stage }: Encounter) {
  const presented = useRef({ hits, damage, startedAt: -Infinity });
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [strike, setStrike] = useState(0);
  const [numbers, setNumbers] = useState<readonly DamageNumber[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    const last = presented.current;
    if (hits <= last.hits) return;
    const now = Date.now();
    const amount = damage - last.damage;
    const burst = now - last.startedAt < STRIKE_MS;
    presented.current = { hits, damage, startedAt: burst ? last.startedAt : now };
    if (burst) {
      setNumbers(current => current.map((item, index) => index === current.length - 1 ? { ...item, amount: item.amount + amount } : item));
    } else {
      setNumbers(current => [...current, { id: hits, amount }].slice(-MAX_DAMAGE_NUMBERS));
      setStrike(count => count + 1);
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        setNumbers(current => current.filter(item => item.id !== hits));
      }, NUMBER_MS);
      timers.current.add(timer);
    }
    // The defeating blow always gets its own cue, even inside a burst.
    if (stage === "defeated") systemAudio?.playFinisher();
    else if (!burst) systemAudio?.playHit();
  }, [hits, damage, stage]);

  return { strike, numbers };
}

function statusLine(encounter: Encounter, unit: Props["unit"], ended: boolean, save: SaveStatus): string {
  const { enemy, stage, units, target, hp } = encounter;
  if (stage === "defeated") {
    const suffix = ended && save === "saving" ? " · saving…" : ended && save === "saved" ? " · saved" : "";
    return `${enemy.name} defeated${suffix}`;
  }
  if (ended) return `Set ended at ${units} of ${target} ${unit === "SECONDS" ? "seconds" : "reps"}. ${enemy.name} held at ${hp.toLocaleString()} HP.`;
  if (stage === "finisher") return "Finisher open";
  if (stage === "staggered") return "Staggered";
  return "Your logged work strikes automatically";
}

export default function EncounterStage({ hunterArt, ended, save, ...input }: Props) {
  const reducedMotion = useReducedMotion();
  const encounter = deriveEncounter(input);
  const { strike, numbers } = useStrikes(encounter);
  const { enemy, hp, maxHp, stage } = encounter;
  const defeated = stage === "defeated";

  return (
    <section className={styles.stage} aria-label="Encounter" data-stage={stage} data-ended={ended}>
      <div className={styles.head}><strong>{enemy.name}</strong><span>{hp.toLocaleString()} / {maxHp.toLocaleString()} HP</span></div>
      <div className={styles.track} role="progressbar" aria-label={`${enemy.name} HP`} aria-valuemin={0} aria-valuemax={maxHp} aria-valuenow={hp}>
        <div style={{ transform: `scaleX(${hp / maxHp})` }} />
      </div>
      <div className={`${styles.arena} ${reducedMotion ? styles.still : ""}`} aria-hidden="true">
        {!reducedMotion && (
          // Remounting on each strike restarts the one-shot animations.
          <div key={strike} data-sprite data-strike={strike} className={`${styles.actors} ${strike ? styles.struck : ""}`}>
            <div className={styles.hunter} style={{ backgroundImage: `url('${hunterArt}')` }} />
            <span className={styles.slash} />
            <div className={`${styles.foe} ${defeated ? styles.fallen : ""}`}>
              <div className={styles.foeArt} style={{ backgroundImage: `url('${enemy.art}')`, filter: enemy.tint }} />
            </div>
          </div>
        )}
        <div className={styles.numbers}>
          {numbers.map(item => <span key={item.id} data-damage>-{item.amount.toLocaleString()}</span>)}
        </div>
        {defeated && !reducedMotion && <span className={styles.finisher}>FINISHER</span>}
      </div>
      <p className={styles.status}>{statusLine(encounter, input.unit, ended, save)}</p>
      {ended && save === "failed" && <p className={styles.failed}>Not saved. No XP or loot.</p>}
      <p className="sr-only" aria-live="polite" data-testid="encounter-announcement">{encounterAnnouncement(encounter)}</p>
    </section>
  );
}
