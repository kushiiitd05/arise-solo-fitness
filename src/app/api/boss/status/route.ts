import { NextRequest, NextResponse } from "next/server";
import { getUserId } from "@/lib/api-auth";
import { supabaseServer } from "@/lib/supabase-server";

/** Mirrors public.strike_world_boss_from_workout (supabase/migrations/20261202000004_*). */
const RAID_RULES = Object.freeze({ damagePerXp: 5, maxSessionDamage: 2500, minLevel: 10 });

interface ParticipationRow {
  boss_id: string;
  damage_dealt: number | string;
  world_bosses: { name: string; current_hp: number; xp_reward: number } | { name: string; current_hp: number; xp_reward: number }[] | null;
}

/** The live raid, this hunter's damage on it, and defeated raids they can still claim. */
export async function GET(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [bossResult, raidResult] = await Promise.all([
    supabaseServer.from("world_bosses")
      .select("id, name, max_hp, current_hp, participants, expires_at, xp_reward")
      .gt("current_hp", 0).gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabaseServer.from("boss_participation")
      .select("boss_id, damage_dealt, world_bosses(name, current_hp, xp_reward)")
      .eq("user_id", userId).is("claimed_at", null).limit(20),
  ]);
  if (bossResult.error || raidResult.error) {
    console.error("[boss/status] Query failed:", bossResult.error ?? raidResult.error);
    return NextResponse.json({ error: "Could not load raid" }, { status: 500 });
  }
  const boss = bossResult.data ?? null;
  const rows = ((raidResult.data ?? []) as ParticipationRow[]).map(row => ({
    ...row, boss: Array.isArray(row.world_bosses) ? row.world_bosses[0] : row.world_bosses,
  }));
  const live = boss ? rows.find(row => row.boss_id === boss.id) : undefined;
  const claimable = rows
    .filter(row => row.boss && row.boss.current_hp <= 0 && Number(row.damage_dealt) > 0)
    .map(row => ({ bossId: row.boss_id, name: row.boss!.name, xpReward: row.boss!.xp_reward, damageDealt: Number(row.damage_dealt) }));
  return NextResponse.json({ boss, myDamage: Number(live?.damage_dealt ?? 0), claimable, ...RAID_RULES });
}
