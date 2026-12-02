import { getUserId } from "@/lib/api-auth";
import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import {
  computeCPI,
  computePerfMod,
  computeWinProbability,
  rollOutcome,
  generateOpponentStats,
  TARGET_REPS,
  type BattleExercise,
} from "@/lib/game/battleEngine";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Display-only names from matchmaking (fallback list or local AI): letters, digits, spaces, simple punctuation. */
const SAFE_NAME = /^[\p{L}\p{N} '.-]{1,40}$/u;
const MAX_REPS_MULTIPLIER = 5;
const DB_ERRORS: Readonly<Record<string, number>> = Object.freeze({ "42501": 403, "54000": 429, "22023": 400, P0002: 404 });

interface BattleRequest {
  readonly exercise: BattleExercise;
  readonly reps: number;
  readonly requestId: string;
  readonly opponentName: string | null;
}

function parseBattle(body: unknown): BattleRequest | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const input = body as Record<string, unknown>;
  const exercise = input.exercise as BattleExercise;
  if (typeof exercise !== "string" || !Object.prototype.hasOwnProperty.call(TARGET_REPS, exercise)) return null;
  const reps = input.repsSubmitted;
  if (!Number.isSafeInteger(reps) || (reps as number) < 0 || (reps as number) > TARGET_REPS[exercise] * MAX_REPS_MULTIPLIER) return null;
  if (typeof input.requestId !== "string" || !UUID.test(input.requestId)) return null;
  const name = typeof input.opponentName === "string" ? input.opponentName.trim() : "";
  return { exercise, reps: reps as number, requestId: input.requestId.toLowerCase(), opponentName: SAFE_NAME.test(name) ? name : null };
}

/**
 * Resolves one arena battle. The outcome is rolled here from saved stats;
 * public.record_arena_battle then enforces the rank gate and daily limit,
 * replays a repeated requestId, applies ELO to the locked rating and commits XP.
 */
export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const battle = parseBattle(await req.json().catch(() => null));
  if (!battle) return NextResponse.json({ error: "Invalid battle request" }, { status: 400 });

  const { data: hunter, error: profileError } = await supabaseServer
    .from("users")
    .select("hunter_rank, user_stats(strength, agility, vitality, intelligence)")
    .eq("id", userId)
    .maybeSingle();
  if (profileError) return NextResponse.json({ error: "Could not load hunter" }, { status: 500 });
  const stats = Array.isArray(hunter?.user_stats) ? hunter.user_stats[0] : hunter?.user_stats;
  if (!hunter || !stats) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (hunter.hunter_rank === "E") return NextResponse.json({ error: "Arena requires Rank D" }, { status: 403 });

  const opponent = generateOpponentStats(hunter.hunter_rank);
  const playerCPI = computeCPI(stats, battle.exercise);
  const opponentCPI = computeCPI(opponent.stats, battle.exercise);
  const winProbability = computeWinProbability(playerCPI, opponentCPI, computePerfMod(battle.reps, battle.exercise));
  const outcome = rollOutcome(winProbability, playerCPI, opponentCPI);

  const { data, error } = await supabaseServer.rpc("record_arena_battle", {
    p_user_id: userId, p_request_id: battle.requestId, p_exercise: battle.exercise, p_reps: battle.reps,
    p_opponent_name: battle.opponentName ?? opponent.name, p_opponent_rank: opponent.rank,
    p_opponent_rating: opponent.baseRating, p_outcome: outcome,
  });
  if (error) {
    const status = DB_ERRORS[error.code] ?? 500;
    if (status === 500) console.error("[arena/battle] Transaction failed:", error);
    return NextResponse.json({ error: status === 500 ? "Could not save battle" : error.message }, { status });
  }
  return NextResponse.json({ ...data, winProbability });
}
