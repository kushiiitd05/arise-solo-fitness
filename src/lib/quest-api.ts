import { NextRequest, NextResponse } from "next/server";
import { getUserId } from "@/lib/api-auth";
import { supabaseServer } from "@/lib/supabase-server";

const failure = (error: { code?: string; message: string }, fallback: string) => {
  const status = error.code === "P0002" ? 404 : error.code === "22023" ? 400 : 500;
  return NextResponse.json({ error: status === 500 ? fallback : error.message }, { status });
};

/** Server-decided, informational missed-day notice. It never removes progress. */
export async function checkDailyPenalty(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await supabaseServer.rpc("check_daily_penalty", { p_user_id: userId });
  if (error) return failure(error, "Could not check daily quests");
  return NextResponse.json(data);
}
