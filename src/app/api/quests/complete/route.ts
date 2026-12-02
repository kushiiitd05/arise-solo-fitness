import { NextResponse } from "next/server";

/**
 * Retired: the app never calls this. Quests are settled by POST /api/xp/award in
 * the same transaction as the workout, so no separate completion request exists.
 */
export async function POST() {
  return NextResponse.json({ error: "Quests are completed by saved workouts. Use /api/xp/award." }, { status: 410 });
}
