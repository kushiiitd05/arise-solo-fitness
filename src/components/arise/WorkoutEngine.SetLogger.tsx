"use client";

import { useState, useSyncExternalStore } from "react";
import { systemAudio } from "@/lib/audio";

const DEFAULT_SET = 5;
const TOUCH_QUERY = "(pointer: coarse)";

const plural = (count: number) => count === 1 ? "rep" : "reps";

/**
 * Log several finished reps at once. A logged set waits for confirmation, so a
 * mistyped number can be undone before it counts toward the target or the fight.
 */
export default function SetLogger({ remaining, disabled, onCommit }: { remaining: number; disabled: boolean; onCommit: (reps: number) => void }) {
  const [size, setSize] = useState(DEFAULT_SET);
  const [staged, setStaged] = useState<number | null>(null);
  if (remaining <= 0) return null;
  const amount = Math.max(1, Math.min(remaining, Math.floor(size) || 1));
  const waiting = staged === null ? null : Math.min(staged, remaining);
  const button = "min-h-[44px] px-4 rounded-xl border font-orbitron font-black text-[10px] tracking-widest uppercase disabled:opacity-40";

  if (waiting !== null) return (
    <div role="group" aria-label="Set waiting to be added" className="mb-2 p-3 rounded-xl border border-amber-300/40 text-left">
      <p role="status" className="mb-2 text-xs text-amber-100">{waiting} {plural(waiting)} · self-reported · not counted yet</p>
      <div className="flex gap-2">
        <button type="button" disabled={disabled} className={`${button} flex-1 border-cyan-200 bg-cyan-200 text-slate-950`}
          onClick={() => { setStaged(null); onCommit(waiting); }}>Add {waiting} {plural(waiting)}</button>
        <button type="button" className={`${button} border-white/20 text-slate-200`}
          onClick={() => { systemAudio?.playClick(); setStaged(null); }}>Undo</button>
      </div>
    </div>
  );

  return (
    <div className="mb-2 flex items-center gap-2">
      <label className="flex items-center gap-2 text-left text-[11px] text-slate-300">
        Set size
        <input type="number" inputMode="numeric" min={1} max={remaining} value={size || ""}
          onChange={event => setSize(Number(event.target.value))} onBlur={() => setSize(amount)}
          className="w-16 min-h-[44px] px-2 rounded-xl border border-white/20 bg-transparent text-center text-base text-white" />
      </label>
      <button type="button" disabled={disabled} className={`${button} flex-1 border-white/20 text-slate-100`}
        onClick={() => { systemAudio?.playClick(); setStaged(amount); }}>Log a set of {amount}</button>
    </div>
  );
}

function subscribeTouch(listener: () => void) {
  const query = window.matchMedia?.(TOUCH_QUERY);
  query?.addEventListener("change", listener);
  return () => query?.removeEventListener("change", listener);
}
const isTouch = () => window.matchMedia?.(TOUCH_QUERY).matches ?? false;

/** Input help that matches the device: touch screens have no Space bar. */
export function RepHint({ timed }: { timed: boolean }) {
  const touch = useSyncExternalStore(subscribeTouch, isTouch, () => false);
  const text = timed ? "Timer counts seconds while running · pause to rest"
    : touch ? "Manual reps are self-reported"
    : "Space bar = +1 rep · manual reps are self-reported";
  return <p className="font-mono text-[10px] text-slate-400 text-center tracking-wider uppercase mt-3">{text}</p>;
}
