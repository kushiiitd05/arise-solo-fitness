import { NextRequest, NextResponse } from "next/server";
import { getUserId } from "@/lib/api-auth";
import { supabaseServer } from "@/lib/supabase-server";

export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (typeof body?.bossId !== "string" || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(body.bossId)) {
    return NextResponse.json({ error: "Invalid boss ID" }, { status: 400 });
  }
  const { data, error } = await supabaseServer.rpc("claim_boss_reward", { p_user_id: userId, p_boss_id: body.bossId });
  if (error) {
    const status = error.code === "P0002" ? 404 : error.code === "22023" ? 400 : 500;
    return NextResponse.json({ error: status === 500 ? "Could not claim boss reward" : error.message }, { status });
  }
  return NextResponse.json(data);
}
