import { z } from "zod";

/**
 * Exercise form guide shape. Model output and shared cache rows are parsed
 * through this schema; anything else is replaced by FALLBACK_GUIDE and never
 * written to the cache that every hunter reads.
 */
const line = z.string().trim().min(1).max(240).refine(text => !/https?:\/\/|<[a-z/!]/i.test(text), "No links or markup");

export const ExerciseGuideSchema = z.object({
  steps: z.array(line).min(3).max(5),
  mistakes: z.array(line).min(2).max(3),
  breathing: z.array(line).min(2).max(3),
  tip: line,
});

export type ExerciseGuide = z.infer<typeof ExerciseGuideSchema>;

export const FALLBACK_GUIDE: ExerciseGuide = Object.freeze({
  steps: Object.freeze([
    "Set up in proper starting position.",
    "Execute the movement with controlled form.",
    "Return to starting position with control.",
  ]) as string[],
  mistakes: Object.freeze([
    "HUNTER WARNING: Rushing reps sacrifices form — quality over quantity.",
    "HUNTER WARNING: Neglecting breathing patterns reduces power output.",
  ]) as string[],
  breathing: Object.freeze(["Inhale during the lowering phase.", "Exhale during the exertion phase."]) as string[],
  tip: "A true hunter masters form before chasing reps.",
});

/** Returns a validated guide with only the known fields, or null. */
export function parseGuide(value: unknown): ExerciseGuide | null {
  const result = ExerciseGuideSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function parseGuideJson(raw: string | null): ExerciseGuide | null {
  if (!raw) return null;
  try {
    return parseGuide(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** exerciseId must already be an allowlisted workout catalog id. */
export function buildGuidePrompt(exerciseId: string): string {
  const name = exerciseId.replace(/_/g, " ");
  return `You are THE SYSTEM, an AI trainer for elite hunters. Generate a JSON exercise guide for "${name}".

Return ONLY valid JSON with this exact shape:
{
  "steps": ["Step 1: ...", "Step 2: ...", "Step 3: ..."],
  "mistakes": ["HUNTER WARNING: ...", "HUNTER WARNING: ..."],
  "breathing": ["Inhale on ...", "Exhale on ..."],
  "tip": "A true hunter..."
}

Rules:
- 3-5 steps describing proper form
- 2-3 mistakes prefixed with "HUNTER WARNING:"
- 2 breathing cues
- 1 closing motivational tip in THE SYSTEM voice
- Generic form guidance only — no personalisation, no links`;
}
