import type { NextRequest } from "next/server";
import { recordQuestProgress } from "@/lib/quest-api";

/** Confirms already-recorded progress; rewards are claimed once by the SQL transaction. */
export async function POST(req: NextRequest) {
  return recordQuestProgress(req, true);
}
