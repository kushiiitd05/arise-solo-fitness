"use client";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Lock, DoorOpen } from "lucide-react";

export default function DungeonGate({ isOpen, onEnter }: { isOpen: boolean; onEnter: () => void }) {
  const reducedMotion = useReducedMotion();
  return <section className="illustrated-gate" aria-label="Dungeon gate">
    <motion.div className="illustrated-gate-scene" aria-hidden="true" initial={reducedMotion ? false : {scale:1.06,opacity:.3}} animate={{scale:1,opacity:isOpen?1:.55}} transition={{duration:reducedMotion?0:1.1,ease:"easeOut"}} />
    <div className="illustrated-gate-copy"><span>{isOpen ? "Gate discovered" : "Sealed gate"}</span><h2>The dungeon<br />is waiting.</h2><p>{isOpen ? "Your next encounter starts with training. Enter the gate and choose your mission." : "Complete your daily quests to stabilize this gate. Your next mission is on the quest board."}</p>
    <button onClick={onEnter} disabled={!isOpen}>{isOpen ? <DoorOpen size={18} /> : <Lock size={18} />}{isOpen ? "Enter training gate" : "Complete daily quests first"}{isOpen && <ArrowUpRight size={18} />}</button></div>
    <span className="illustrated-gate-credit">Official ARISE story artwork · Netmarble</span>
  </section>;
}
