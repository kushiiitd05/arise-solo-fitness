import { getUserId } from "@/lib/api-auth";
import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (typeof body?.trialPassed !== "boolean" || !["E", "D", "C", "B", "A", "S", "NATIONAL"].includes(body.expectedRank)) {
    return NextResponse.json({ error: "A trial outcome and expected rank are required" }, { status: 400 });
  }
  const { data, error } = await supabaseServer.rpc("advance_hunter_rank", {
    p_user_id: userId, p_expected_rank: body.expectedRank, p_trial_passed: body.trialPassed,
  });
  if (error) {
    const status = error.code === "P0002" ? 404 : error.code === "22023" ? 400 : error.code === "42501" ? 403 : 500;
    return NextResponse.json({ error: status === 500 ? "Could not save rank trial" : error.message }, { status });
  }
  return NextResponse.json(data);
}
