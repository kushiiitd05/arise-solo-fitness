"use client";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Ghost, ArrowRight } from "lucide-react";

const soldiers = [
  {name:"Igris",title:"The Blood-Red Commander",art:"/art/igris.webp",ability:"Commander Presence",bonus:"+10% strength"},
  {name:"Beru",title:"The Ant King",art:"/art/beru.webp",ability:"Ant Swarm",bonus:"+12% agility"},
];
export default function ShadowArchive() {
  const [index,setIndex] = useState(0);
  const [summon,setSummon] = useState(0);
  const reducedMotion = useReducedMotion();
  const selected=soldiers[index];
  return <section className="shadow-archive" aria-label="Shadow army preview">
    <div className="shadow-archive-copy"><span>Army of shadows</span><h2>They answer<br />your call.</h2><p>Win boss encounters in cloud play to earn extraction tokens and build your army.</p><div className="shadow-choices" role="group" aria-label="Choose a shadow">{soldiers.map((s,i)=><button key={s.name} aria-pressed={index===i} onClick={()=>{setIndex(i);setSummon(0);}}><span>{s.name}</span><small>{s.title}</small></button>)}</div><div className="shadow-ability"><Ghost size={19}/><div><strong>{selected.ability}</strong><span>{selected.bonus} in ARISE Fitness</span></div></div><button className="shadow-summon" onClick={()=>setSummon(n=>n+1)}>Preview summon <ArrowRight size={17}/></button><small className="shadow-preview-note">Sample army preview. Your cloud collection is separate.</small></div>
    <div className="shadow-stage"><AnimatePresence mode="wait"><motion.div className="shadow-character" key={`${index}-${summon}`} role="img" aria-label={`${selected.name} official character artwork`} style={{backgroundImage:`url('${selected.art}')`}} initial={reducedMotion?false:{opacity:0,filter:"brightness(0)",y:24}} animate={{opacity:1,filter:"brightness(1)",y:0}} exit={{opacity:0,transition:{duration:.12}}} transition={{duration:reducedMotion?0:.7,ease:"easeOut"}} /></AnimatePresence><div className="shadow-name"><span>{selected.title}</span><strong>{selected.name}</strong></div></div>
  </section>;
}
