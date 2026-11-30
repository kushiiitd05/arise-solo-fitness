"use client";
import { ExternalLink, Lock, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useGameDialog } from "./useGameDialog";

const entries=[
  {title:"The Awakening",description:"Every hunter begins somewhere. A new daily training quest is the first step in your own progression.",art:"/art/jinwoo-portrait.webp"},
  {title:"Beyond the Gate",description:"A gate is a challenge waiting to be entered. Complete your quests, earn XP, and prepare for the next encounter.",art:"/art/dungeon-gate.webp"},
  {title:"Army of Shadows",description:"Boss encounters reward extraction tokens. Use them in cloud play to attempt a shadow extraction and grow your army.",art:"/art/beru.webp"},
];
export default function Reader({chapterId,onClose,isUnlocked}:{chapterId:string;onClose:()=>void;isUnlocked:boolean}){
 const ref=useGameDialog(onClose);const reduced=useReducedMotion();const index=Math.max(0,Math.min(entries.length-1,(Number(chapterId)||1)-1));const entry=entries[index];
 return <motion.div className="archive-overlay" ref={ref} role="dialog" aria-modal="true" aria-label="Hunter archive" initial={reduced?false:{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
 <button className="archive-close" aria-label="Close hunter archive" onClick={onClose}><X size={23}/></button><div className="archive-art" role="img" aria-label={entry.title} style={{backgroundImage:`url('${entry.art}')`}}/><article><span>Hunter archive / Chapter {chapterId}</span><h2>{entry.title}</h2>{isUnlocked?<><p>{entry.description}</p><a href={`https://sololeveling.netmarble.com/en/secretfiles/0/${Math.min(index+1,3)}`} target="_blank" rel="noopener noreferrer">Explore the official story <ExternalLink size={17}/></a><small>Fitness progression notes with official promotional artwork. The full story opens on Netmarble.</small></>:<p><Lock size={20}/> Continue your training to unlock this archive.</p>}</article>
 </motion.div>;
}
