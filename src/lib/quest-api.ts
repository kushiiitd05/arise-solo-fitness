import { NextRequest, NextResponse } from "next/server";
import { getUserId } from "@/lib/api-auth";
import { supabaseServer } from "@/lib/supabase-server";

export async function recordQuestProgress(req: NextRequest, complete = false) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body.questId !== "string" || !body.questId || body.questId.length > 100 ||
      (!complete && (typeof body.newCurrent !== "number" || !Number.isFinite(body.newCurrent) || body.newCurrent < 0 || body.newCurrent > 1_000_000))) {
    return NextResponse.json({ error: "Invalid quest progress" }, { status: 400 });
  }
  const { data, error } = await supabaseServer.rpc("record_quest_progress", {
    p_user_id: userId,
    p_quest_id: body.questId,
    p_current: complete ? null : body.newCurrent,
    p_complete: complete,
  });
  if (error) {
    const status = error.code === "P0002" ? 404 : error.code === "22023" ? 400 : 500;
    return NextResponse.json({ error: status === 500 ? "Could not save quest progress" : error.message }, { status });
  }
  return NextResponse.json(data);
}
