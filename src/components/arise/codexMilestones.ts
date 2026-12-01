import type { GameState } from "@/lib/gameReducer";

export interface TrainingArc {
  id: string;
  title: string;
  description: string;
  requirement: string;
  progress: number;
  complete: boolean;
}

const rankOrder = ["E", "D", "C", "B", "A", "S", "NATIONAL"];
const ratio = (current: number, target: number) => Number.isFinite(current) ? Math.max(0, Math.min(1, current / target)) : 0;

/** Original fitness milestones. This derives presentation only; it never grants rewards. */
export function trainingArcs(state: GameState): TrainingArc[] {
  const stats = state.stats;
  const rank = rankOrder.indexOf(state.user.rank);
  const awakened = !!state.user.id && state.user.jobClass !== "NONE";
  const values = [
    { id: "first-contract", title: "The first contract", description: "Choose your path and answer the training call.", requirement: "Awaken your hunter", progress: awakened ? 1 : 0 },
    { id: "first-fieldwork", title: "First fieldwork", description: "Put the first completed session on your record.", requirement: "Complete 1 workout", progress: ratio(stats.totalWorkouts, 1) },
    { id: "field-preparation", title: "Field preparation", description: "Turn your first effort into a repeatable training habit.", requirement: "Complete 5 workouts", progress: ratio(stats.totalWorkouts, 5) },
    { id: "license-trial", title: "The license trial", description: "Meet your requirements and prove yourself in the next rank trial.", requirement: "Earn D rank through its trial", progress: rank >= 1 ? 1 : 0 },
    { id: "shadow-pact", title: "A shadow pact", description: "Claim a boss reward and recruit your first shadow in cloud play.", requirement: "Own 1 shadow", progress: ratio(state.shadows.length, 1) },
    { id: "seven-day-watch", title: "Seven-day watch", description: "Build a training streak that survives beyond a single good day.", requirement: "Achieve a 7-day best streak", progress: ratio(stats.longestStreak, 7) },
    { id: "vanguard", title: "The vanguard", description: "Keep preparing, then earn the A-rank hunter license.", requirement: "Earn A rank through its trial", progress: rank >= 4 ? 1 : 0 },
    { id: "hunter-legacy", title: "A hunter's legacy", description: "Pair a high hunter rank with a substantial record of training.", requirement: "Reach S rank and 100 completed workouts", progress: ((rank >= 5 ? 1 : 0) + ratio(stats.totalWorkouts, 100)) / 2 },
  ];
  return values.map(arc => ({ ...arc, progress: Math.round(arc.progress * 100), complete: arc.progress >= 1 }));
}

export function nextTrainingArc(arcs: TrainingArc[]): TrainingArc | undefined {
  return arcs.find(arc => !arc.complete);
}
