"use client";

import { useEffect, useState } from "react";
import { formatCountdown, secondsUntilUtcReset } from "./Dashboard.countdown";

/** Owns its one-second tick so the rest of the dashboard does not re-render. */
export default function DailyReset({ demoMode = false }: { demoMode?: boolean }) {
  const [countdown, setCountdown] = useState("--:--:--");
  useEffect(() => {
    if (demoMode) return;
    const tick = () => setCountdown(formatCountdown(secondsUntilUtcReset(new Date())));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [demoMode]);

  if (demoMode) return <span className="system-readout text-[11px] text-slate-300">Sandbox: no daily reset</span>;
  return (
    <div className="flex flex-col sm:items-end">
      <span className="system-readout text-[11px] text-[#F87171] font-black">Resets 00:00 UTC</span>
      <span className="system-readout text-[14px] text-white font-black mt-1 tabular-nums">{countdown}</span>
    </div>
  );
}
