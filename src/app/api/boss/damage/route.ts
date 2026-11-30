import { NextRequest, NextResponse } from "next/server";
import { getUserId } from "@/lib/api-auth";
import { supabaseServer } from "@/lib/supabase-server";

export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (typeof body?.bossId !== "string" || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(body.bossId) ||
      typeof body.damage !== "number" || !Number.isInteger(body.damage) || body.damage < 1 || body.damage > 1000) {
    return NextResponse.json({ error: "Invalid boss damage" }, { status: 400 });
  }
  const { data, error } = await supabaseServer.rpc("damage_world_boss", { p_user_id: userId, p_boss_id: body.bossId, p_damage: body.damage });
  if (error) return NextResponse.json({ error: "Could not record damage" }, { status: error.code === "P0002" ? 404 : 500 });
  return NextResponse.json(data);
}
