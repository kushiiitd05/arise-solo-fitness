"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, BookOpen, Check, ExternalLink, Ghost, Search, Swords, Target } from "lucide-react";
import type { GameState } from "@/lib/gameReducer";
import hunterData from "@/lib/data/hunterCodex.json";
import { SHADOWS_DB } from "@/lib/game/shadowSystem";
import { nextTrainingArc, trainingArcs } from "./codexMilestones";
import styles from "./HunterCodex.module.css";

const hunters = hunterData;
const tabs = [
  { id: "characters", label: "Characters", icon: Swords },
  { id: "shadows", label: "Shadows", icon: Ghost },
  { id: "story", label: "Training story", icon: BookOpen },
] as const;
type Tab = typeof tabs[number]["id"];
const shadowArt: Record<string, string> = { Igris: "/art/igris.webp", Beru: "/art/beru.webp" };

export interface HunterCodexProps {
  state: GameState;
  onTrain?: () => void;
}

export default function HunterCodex({ state, onTrain }: HunterCodexProps) {
  const [tab, setTab] = useState<Tab>("characters");
  const [query, setQuery] = useState("");
  const [hunterId, setHunterId] = useState(hunters[0].id);
  const [shadowId, setShadowId] = useState(SHADOWS_DB[0].id);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const reduceMotion = useReducedMotion();
  const normalized = query.trim().toLocaleLowerCase();
  const filtered = hunters.filter(hunter => hunter.name.toLocaleLowerCase().includes(normalized));
  const selectedHunter = filtered.find(hunter => hunter.id === hunterId) || filtered[0];
  const selectedShadow = SHADOWS_DB.find(shadow => shadow.id === shadowId) || SHADOWS_DB[0];
  const arcs = trainingArcs(state);
  const nextArc = nextTrainingArc(arcs);
  const completedArcs = arcs.filter(arc => arc.complete).length;
  const handleTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let target = index;
    if (event.key === "ArrowRight") target = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") target = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") target = 0;
    else if (event.key === "End") target = tabs.length - 1;
    else return;
    event.preventDefault();
    setTab(tabs[target].id);
    tabRefs.current[target]?.focus();
  };

  return <section className={styles.codex} aria-label="Hunter codex">
    <header className={styles.header}>
      <div><p className={styles.context}>Hunter field archive</p><h2>The hunter archive.</h2></div>
      <p className={styles.intro}>Explore the official character catalogue, inspect your shadow roster, and follow the next chapter of your training.</p>
    </header>

    <div className={styles.tabs} role="tablist" aria-label="Hunter archive views">{tabs.map(({ id, label, icon: Icon }, index) => <button key={id} id={`codex-tab-${id}`} role="tab" aria-selected={tab === id} aria-controls={`codex-panel-${id}`} tabIndex={tab === id ? 0 : -1} ref={element => { tabRefs.current[index] = element; }} onKeyDown={event => handleTabKey(event, index)} onClick={() => setTab(id)}><Icon size={17} />{label}<span>{id === "characters" ? hunters.length : id === "shadows" ? SHADOWS_DB.length : `${completedArcs}/${arcs.length}`}</span></button>)}</div>

    <div id="codex-panel-characters" role="tabpanel" aria-labelledby="codex-tab-characters" hidden={tab !== "characters"} tabIndex={0}>
      {tab === "characters" && <>
        <div className={styles.searchRow}><label className={styles.search}><Search size={17} /><span className={styles.srOnly}>Search characters</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search character names" /></label><p role="status">{filtered.length} of {hunters.length} characters</p></div>
        {selectedHunter ? <>
          <div className={styles.featured}>
            <div className={styles.featuredCopy}><span>Official character artwork</span><h3>{selectedHunter.name}</h3><p>Meet the hunters of Solo Leveling:ARISE.</p><a href={selectedHunter.sourcePage} target="_blank" rel="noopener noreferrer">Explore the official game <ExternalLink size={15} /></a></div>
            <div className={styles.featuredArt}><AnimatePresence mode="wait"><motion.div key={selectedHunter.id} className={styles.artLayer} initial={reduceMotion ? false : { opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: reduceMotion ? 0 : 0.28 }}><Image src={selectedHunter.portrait} alt={`${selectedHunter.name} official character portrait`} fill sizes="(max-width:700px) 100vw, 50vw" unoptimized style={{ objectFit: "contain" }} /></motion.div></AnimatePresence></div>
          </div>
          <div className={styles.hunterGrid} role="group" aria-label="Character catalogue">{filtered.map(hunter => <button key={hunter.id} onClick={() => setHunterId(hunter.id)} aria-pressed={selectedHunter.id === hunter.id} className={styles.hunterCard}><div className={styles.thumbnail}><Image src={hunter.thumb} alt="" width={94} height={260} loading="lazy" unoptimized /></div><span>{hunter.name}</span></button>)}</div>
        </> : <div className={styles.empty}><Search size={26} /><h3>No matching characters</h3><p>Try another name or clear the search.</p><button onClick={() => setQuery("")}>Show all characters</button></div>}
        <p className={styles.credit}>Character artwork © Netmarble / D&amp;C MEDIA. Guest character rights remain with their respective owners. Unofficial fan reference.</p>
      </>}
    </div>

    <div id="codex-panel-shadows" role="tabpanel" aria-labelledby="codex-tab-shadows" hidden={tab !== "shadows"} tabIndex={0}>
      {tab === "shadows" && <>
        <div className={styles.shadowFeature}>
          <div className={styles.featuredCopy}><span>{state.shadows.includes(selectedShadow.id) ? "In your army" : "Shadow roster"}</span><h3>{selectedShadow.name}</h3><p>{selectedShadow.ability}</p><div className={styles.buff}><Ghost size={18} />+{Math.round((selectedShadow.buff.multiplier - 1) * 100)}% {selectedShadow.buff.stat}<small>ARISE Fitness bonus</small></div><p className={styles.explainer}>Complete boss encounters in cloud play to earn extraction tokens. Your roster shows which shadows are already in your army.</p></div>
          <div className={styles.featuredArt}>{shadowArt[selectedShadow.name] ? <Image src={shadowArt[selectedShadow.name]} alt={`${selectedShadow.name} official shadow artwork`} fill sizes="(max-width:700px) 100vw,50vw" unoptimized style={{ objectFit: "contain" }} /> : <div className={styles.unknownArt}><Ghost size={72} /><span>Portrait not catalogued</span></div>}</div>
        </div>
        <div className={styles.shadowGrid} role="group" aria-label="All shadow soldiers">{SHADOWS_DB.map(shadow => <button key={shadow.id} aria-pressed={selectedShadow.id === shadow.id} className={styles.shadowCard} onClick={() => setShadowId(shadow.id)}><div><strong>{shadow.name}</strong><span>{shadow.rank} rank</span></div><p>{shadow.ability}</p><small>{state.shadows.includes(shadow.id) ? <><Check size={13} /> In your army</> : "Unrecruited"}</small></button>)}</div>
        <p className={styles.credit}>Roster ranks and bonuses describe this fitness app. Sourced artwork is available for Igris and Beru; other portraits use a labelled symbol.</p>
      </>}
    </div>

    <div id="codex-panel-story" role="tabpanel" aria-labelledby="codex-tab-story" hidden={tab !== "story"} tabIndex={0}>
      {tab === "story" && <>
        <div className={styles.storyLead}><div><span>Your training adaptation</span><h3>{nextArc ? nextArc.title : "A story built through training."}</h3><p>{nextArc ? nextArc.requirement : "All eight training milestones are complete. Keep building your hunter's record."}</p></div>{onTrain && <button onClick={onTrain}><Target size={17} />Start a workout <ArrowUpRight size={17} /></button>}</div>
        <p className={styles.storyNote}>These eight original fitness arcs follow your saved hunter progress. Read the source story on the publisher&apos;s site.</p>
        <ol className={styles.arcs}>{arcs.map((arc, index) => <li key={arc.id} data-complete={arc.complete} data-current={arc.id === nextArc?.id}><div className={styles.arcMarker}>{arc.complete ? <Check size={18} aria-label="Complete" /> : index + 1}</div><div className={styles.arcCopy}><div><span>Chapter {index + 1}</span><strong>{arc.complete ? "Complete" : arc.id === nextArc?.id ? "Next objective" : "Upcoming"}</strong></div><h4>{arc.title}</h4><p>{arc.description}</p><span className={styles.requirement}>{arc.requirement}</span><div className={styles.milestoneProgress} role="progressbar" aria-label={`${arc.title} progress`} aria-valuenow={arc.progress} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${arc.progress}%` }} /></div></div></li>)}</ol>
        <a className={styles.publisherLink} href="https://sololeveling.netmarble.com/en/secretfiles/0/1" target="_blank" rel="noopener noreferrer">Read the official hunter dossiers <ExternalLink size={16} /></a>
      </>}
    </div>
  </section>;
}
