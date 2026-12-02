import { motion } from "framer-motion";
import { systemAudio } from "@/lib/audio";

const RANK_COLORS: Record<string, string> = { S: "#F59E0B", A: "#EF4444", B: "#8B5CF6", C: "#06B6D4", D: "#10B981", E: "#94A3B8" };

interface WorkoutSummaryProps {
  syncError: string;
  notice: string;
  demoMode: boolean;
  cameraUsed: boolean;
  timed: boolean;
  cleared: boolean;
  failed: boolean;
  intensityRank: string;
  units: number;
  flawlessReps: number;
  xpEarned: number;
  retrying: boolean;
  onRetry: () => void;
  onClose: () => void;
}

/** Result panel shown when no animated progression receipt is available (failure or offline). */
export default function WorkoutSummary({ syncError, notice, demoMode, cameraUsed, timed, cleared, failed, intensityRank, units, flawlessReps, xpEarned, retrying, onRetry, onClose }: WorkoutSummaryProps) {
  const canRetry = failed && !demoMode;
  const rankColor = RANK_COLORS[intensityRank] || "#06B6D4";
  const badge = timed ? "SELF-REPORTED TIMED HOLD" : cameraUsed ? `CAMERA COUNT: [ ${intensityRank} ] · SELF-REPORTED` : "MANUAL WORKOUT · SELF-REPORTED";
  const stats = [
    { label: timed ? "SECONDS" : "REPS", value: units, color: "#06B6D4" },
    { label: "FLAWLESS", value: timed ? "—" : flawlessReps, color: "#A855F7" },
    { label: "XP REWARD", value: failed ? "—" : `+${xpEarned}`, color: "#F59E0B" },
  ];
  return (
    <motion.div key="complete" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="text-center py-4">
      <h2 className="font-orbitron font-black text-2xl mb-1 tracking-tight uppercase" style={{ color: "#06B6D4", textShadow: "0 0 30px rgba(6,182,212,0.6)" }}>
        {failed || syncError ? "WORKOUT FINISHED" : cleared ? "MISSION CLEARED" : "SET SAVED"}
      </h2>
      <div className="font-mono text-[10px] font-bold tracking-[0.2em] mb-6 px-4 py-1.5 inline-block rounded"
        style={{ color: rankColor, background: `${rankColor}15`, border: `1px solid ${rankColor}40`, boxShadow: `0 0 12px ${rankColor}30` }}>
        {badge}
      </div>

      {syncError && <p role="alert" className="text-sm leading-relaxed text-amber-200 mb-5">{syncError}</p>}
      {notice && <p role="status" className="text-sm leading-relaxed text-cyan-200 mb-5">{notice}</p>}
      {demoMode && <p className="text-xs text-slate-400 mb-5">Demo progress is stored on this device.</p>}
      <div className="grid grid-cols-3 gap-3 mb-8">
        {stats.map(stat => (
          <div key={stat.label} className="p-4 flex flex-col items-center"
            style={{ background: `${stat.color}08`, border: `1px solid ${stat.color}20`, borderRadius: "16px", boxShadow: `inset 0 0 15px ${stat.color}05` }}>
            <div className="font-orbitron font-black text-xl mb-1 tracking-tight" style={{ color: stat.color, textShadow: `0 0 15px ${stat.color}50` }}>{stat.value}</div>
            <div className="font-mono text-[7px] text-slate-600 uppercase tracking-widest font-black">{stat.label}</div>
          </div>
        ))}
      </div>

      {canRetry && (
        <button onClick={() => { systemAudio?.playClick(); onRetry(); }} disabled={retrying}
          className="w-full mb-3 py-4 font-orbitron font-black tracking-[0.3em] text-xs rounded-2xl border border-amber-300/40 text-amber-200 hover:bg-amber-300/10 disabled:opacity-40">
          {retrying ? "SAVING…" : "RETRY SAVE"}
        </button>
      )}
      <button onClick={() => { systemAudio?.playClick(); onClose(); }}
        className="w-full py-4 font-orbitron font-black tracking-[0.5em] text-xs relative overflow-hidden group"
        style={{ background: "linear-gradient(135deg, #06B6D4, #38BDF8)", color: "#030308", borderRadius: "16px", boxShadow: "0 4px 30px rgba(6,182,212,0.4)" }}>
        <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
        <span className="relative z-10 uppercase">Return to hunter status</span>
      </button>
    </motion.div>
  );
}
