import { NextRequest, NextResponse } from "next/server";
import { getUserId } from "@/lib/api-auth";
import { supabaseServer } from "@/lib/supabase-server";
import { BOSS_ROSTER } from "@/lib/data/bossRoster";

export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: hunter, error: userError } = await supabaseServer.from("users").select("level").eq("id", userId).maybeSingle();
  if (userError) return NextResponse.json({ error: "Could not load hunter" }, { status: 500 });
  if (!hunter) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const eligible = BOSS_ROSTER.filter(boss => boss.minLevelRequired <= hunter.level);
  if (!eligible.length) return NextResponse.json({ error: "Reach level 10 to enter a world raid" }, { status: 403 });
  const template = eligible[Math.floor(Math.random() * eligible.length)];
  const { data, error } = await supabaseServer.rpc("spawn_world_boss", {
    p_name: template.name, p_max_hp: template.maxHp, p_template_id: template.id,
    p_xp_reward: ({ E: 200, D: 500, C: 1000, B: 2000, A: 5000, S: 10000, NATIONAL: 10000, MONARCH: 10000 } as Record<string, number>)[template.rank],
  });
  if (error) return NextResponse.json({ error: "Could not spawn raid" }, { status: 500 });
  return NextResponse.json({ boss: data });
}
