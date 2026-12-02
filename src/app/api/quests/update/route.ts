import { NextResponse } from "next/server";

/**
 * Retired: this endpoint let a client set quest progress directly. Quest reps
 * are now recorded by POST /api/xp/award in the same transaction as the workout.
 */
export async function POST() {
  return NextResponse.json({ error: "Quest progress is recorded from saved workouts. Use /api/xp/award." }, { status: 410 });
}
