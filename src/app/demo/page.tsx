"use client";

import { useEffect, useReducer, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw, FlaskConical } from "lucide-react";
import Dashboard from "@/components/arise/Dashboard";
import SystemNotification from "@/components/system/SystemNotification";
import { gameReducer } from "@/lib/gameReducer";
import { createTrainingState, readTrainingState, DEMO_STORAGE_KEY } from "@/lib/demo/trainingState";

export default function TrainingDemo() {
  const [state, dispatch] = useReducer(gameReducer, undefined, createTrainingState);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { dispatch({ type: "SET_DATA", payload: readTrainingState(localStorage.getItem(DEMO_STORAGE_KEY)) }); }
    catch { /* Private browsing may disable storage. Training still works. */ }
    // This boundary intentionally hydrates browser-only storage after SSR.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state)); } catch { /* In-memory fallback. */ }
  }, [ready, state]);
  return (
    <>
      <div className="demo-banner">
        <div><FlaskConical size={17} /><strong>Training sandbox</strong><span>Fictional hunter · progress stays in this browser</span></div>
        <nav aria-label="Demo controls">
          <button onClick={() => dispatch({ type: "SET_DATA", payload: createTrainingState() })}><RotateCcw size={14} />Reset demo</button>
          <Link href="/"><ArrowLeft size={14} />Back to ARISE</Link>
        </nav>
      </div>
      {ready ? <Dashboard state={state} dispatch={dispatch} demoMode /> : <p role="status">Preparing training…</p>}
      <SystemNotification notifications={state.notifications} onDismiss={id => dispatch({ type: "DISMISS_NOTIFICATION", payload: id })} />
    </>
  );
}
