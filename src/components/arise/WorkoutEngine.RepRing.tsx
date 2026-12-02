"use client";

import { motion } from "framer-motion";

const CIRCUMFERENCE = 2 * Math.PI * 54;

/** The counted reps or held seconds against the prescribed target. */
export default function RepRing({ units, target, timed }: { units: number; target: number; timed: boolean }) {
  const progress = target > 0 ? Math.min(1, units / target) : 0;
  return (
    <div className="relative w-40 h-40 mx-auto mb-4">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(6,182,212,0.1)" strokeWidth="8" />
        <motion.circle
          cx="60" cy="60" r="54" fill="none" stroke="#8cd7ee" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
          transition={{ duration: 0.25, ease: "easeOut" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.div
          key={units}
          initial={{ scale: 1.25, opacity: 0.5 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="font-orbitron font-black leading-none text-slate-100"
          style={{ fontSize: "3.25rem" }}
        >
          {units}
        </motion.div>
        <div className="font-mono text-[10px] text-slate-400 uppercase tracking-[0.3em] font-black mt-1">
          / {target} {timed ? "SEC" : ""}
        </div>
      </div>
    </div>
  );
}
