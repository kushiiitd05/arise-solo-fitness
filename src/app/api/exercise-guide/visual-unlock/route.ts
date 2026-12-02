import { getUserId } from "@/lib/api-auth";
import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { getWorkoutExercise } from "@/lib/game/workoutCatalog";

/**
 * Unlocks the form visual for one catalog exercise. The mana check, the mana
 * spend and the image record commit together in public.unlock_exercise_visual
 * with the hunter row locked, so concurrent unlocks cannot overspend.
 */
export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const exercise = getWorkoutExercise(body?.exerciseId);
  if (!exercise) return NextResponse.json({ error: "Unknown exercise" }, { status: 400 });

  // The URL is the image (rendered on demand); the prompt uses only the catalog id.
  const prompt = `${exercise.id.replace(/_/g, " ")} fitness exercise demonstration proper form`;
  const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}`;

  const { data, error } = await supabaseServer.rpc("unlock_exercise_visual", {
    p_user_id: userId, p_exercise_id: exercise.id, p_image_url: imageUrl,
  });
  if (error) {
    const status = error.code === "P0002" ? 404 : error.code === "22023" ? 400 : 500;
    if (status === 500) console.error("[visual-unlock] Transaction failed:", error);
    return NextResponse.json({ error: status === 500 ? "Could not unlock visual" : error.message }, { status });
  }
  if (!data?.success) {
    return NextResponse.json({ error: "Insufficient mana", available: data?.available ?? 0 }, { status: 402 });
  }
  return NextResponse.json({ imageUrl: data.imageUrl, manaRemaining: data.manaRemaining, alreadyUnlocked: data.alreadyUnlocked === true });
}
