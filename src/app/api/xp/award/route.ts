import { getUserId } from "@/lib/api-auth";
import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { parseWorkoutClaim } from "@/lib/game/workoutCatalog";

/**
 * Saves one workout session. The client sends what was done
 * ({exerciseId, acceptedReps | durationSeconds, requestId}); the database
 * transaction decides the XP, applies daily caps and advances quests.
 */
export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const claim = parseWorkoutClaim(await req.json().catch(() => null));
  if (!claim) return NextResponse.json({ error: "Invalid workout session" }, { status: 400 });
  const { data, error } = await supabaseServer.rpc("record_workout_session", {
    p_user_id: userId, p_request_id: claim.requestId, p_exercise_id: claim.exerciseId,
    p_units: claim.units, p_active_seconds: claim.activeSeconds,
  });
  if (error) {
    const status = error.code === "P0002" ? 404 : error.code === "22023" ? 400 : 500;
    return NextResponse.json({ error: status === 500 ? "Could not save workout reward" : error.message }, { status });
  }
  return NextResponse.json(data);
}
