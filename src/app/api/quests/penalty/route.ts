import type { NextRequest } from "next/server";
import { checkDailyPenalty } from "@/lib/quest-api";

/** Flags yesterday's uncleared quests once and resets a broken streak. Informational only. */
export async function POST(req: NextRequest) {
  return checkDailyPenalty(req);
}
