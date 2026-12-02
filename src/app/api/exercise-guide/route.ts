import { getUserId } from "@/lib/api-auth";
import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { ollamaGenerate } from "@/lib/ai/ollamaClient";
import { aiCache } from "@/lib/ai/sessionCache";
import { getWorkoutExercise } from "@/lib/game/workoutCatalog";
import { FALLBACK_GUIDE, buildGuidePrompt, parseGuide, parseGuideJson } from "./guide";

/**
 * Form guide for one catalog exercise. Only allowlisted IDs reach the cache or
 * the model, and only schema-valid model output is shared with other hunters.
 */
export async function GET(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const exercise = getWorkoutExercise(req.nextUrl.searchParams.get("exerciseId"));
  if (!exercise) return NextResponse.json({ error: "Unknown exercise" }, { status: 400 });

  // Layer 1: in-process cache (holds validated guides only)
  const cacheKey = `exercise:${exercise.id}`;
  const memory = aiCache.has(cacheKey) ? parseGuideJson(aiCache.get(cacheKey) ?? null) : null;
  if (memory) return NextResponse.json({ guide: memory });

  // Layer 2: shared DB cache; a malformed row is regenerated and replaced
  const { data: dbRow } = await supabaseServer
    .from("exercise_guides")
    .select("guide_json")
    .eq("exercise_id", exercise.id)
    .maybeSingle();
  const cached = parseGuide(dbRow?.guide_json);
  if (cached) {
    aiCache.set(cacheKey, JSON.stringify(cached));
    return NextResponse.json({ guide: cached });
  }

  // Layer 3: generate; the fallback is served but never cached
  const generated = parseGuideJson(await ollamaGenerate(buildGuidePrompt(exercise.id), { format: "json" }));
  if (!generated) return NextResponse.json({ guide: FALLBACK_GUIDE });

  const { error } = await supabaseServer
    .from("exercise_guides")
    .upsert({ exercise_id: exercise.id, guide_json: generated }, { onConflict: "exercise_id" });
  if (error) console.error("[exercise-guide] Cache write failed:", error.message);
  aiCache.set(cacheKey, JSON.stringify(generated));
  return NextResponse.json({ guide: generated });
}
