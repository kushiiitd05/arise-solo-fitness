import { getUserId } from "@/lib/api-auth";
import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!Number.isSafeInteger(body?.amount) || body.amount <= 0 || body.amount > 100_000 ||
    typeof body.requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.requestId)) {
    return NextResponse.json({ error: "Invalid workout reward" }, { status: 400 });
  }
  const { data, error } = await supabaseServer.rpc("award_workout_xp", {
    p_user_id: userId, p_amount: body.amount, p_request_id: body.requestId,
  });
  if (error) {
    const status = error.code === "P0002" ? 404 : error.code === "22023" ? 400 : 500;
    return NextResponse.json({ error: status === 500 ? "Could not save workout reward" : error.message }, { status });
  }
  return NextResponse.json(data);
}
