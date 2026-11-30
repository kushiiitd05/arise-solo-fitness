import type { NextRequest } from "next/server";
import { recordQuestProgress } from "@/lib/quest-api";

export async function POST(req: NextRequest) {
  return recordQuestProgress(req);
}
