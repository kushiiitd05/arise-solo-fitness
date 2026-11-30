import { getUserId } from "@/lib/api-auth";
import { NextRequest, NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";

const JOBS = ["NONE", "FIGHTER", "MAGE", "ASSASSIN", "TANK", "HEALER"];

export async function GET(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [userRes, statsRes] = await Promise.all([
    supabase.from("users").select("*").eq("id", userId).maybeSingle(),
    supabase.from("user_stats").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  if (userRes.error || statsRes.error) return NextResponse.json({ error: "Database error" }, { status: 500 });
  if (!userRes.data) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json({ user: userRes.data, stats: statsRes.data ?? null });
}

export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || (body.id && body.id !== userId)) return NextResponse.json({ error: "Invalid user identity" }, { status: 403 });
  if (typeof body.username !== "string" || !body.username.trim() || body.username.trim().length > 30 || !JOBS.includes(body.jobClass ?? "NONE")) {
    return NextResponse.json({ error: "Invalid profile" }, { status: 400 });
  }
  // A repeated registration must never reset XP, rank, or earned stat points.
  const { error } = await supabase.from("users").upsert({
    id: userId,
    username: body.username.trim(),
    email: typeof body.email === "string" ? body.email : "",
    avatar_url: typeof body.avatar === "string" ? body.avatar : null,
    job_class: body.jobClass ?? "NONE",
  }, { onConflict: "id", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: "Could not create profile" }, { status: 500 });
  // Auth signup precreates a NONE-class row. Finish its first awakening, while a
  // repeated registration for an established hunter leaves class/progression intact.
  if (body.jobClass && body.jobClass !== "NONE") {
    const { error: awakenError } = await supabase.from("users").update({
      username: body.username.trim(), job_class: body.jobClass,
      avatar_url: typeof body.avatar === "string" ? body.avatar : null,
    }).eq("id", userId).eq("job_class", "NONE");
    if (awakenError) return NextResponse.json({ error: "Could not finish awakening" }, { status: 500 });
  }
  const { error: statsError } = await supabase.from("user_stats").upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
  if (statsError) return NextResponse.json({ error: "Could not initialize stats" }, { status: 500 });
  const { data, error: readError } = await supabase.from("users").select("*").eq("id", userId).maybeSingle();
  if (readError || !data) return NextResponse.json({ error: "Could not load profile" }, { status: 500 });
  return NextResponse.json({ user: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const allowed = ["username", "avatar_url", "job_class", "title"];
  if (!body || Array.isArray(body) || typeof body !== "object" || !Object.keys(body).length || Object.keys(body).some(key => !allowed.includes(key))) {
    return NextResponse.json({ error: "Only profile fields can be changed" }, { status: 400 });
  }
  if (("username" in body && (typeof body.username !== "string" || !body.username.trim() || body.username.length > 30)) ||
      ("job_class" in body && !JOBS.includes(body.job_class)) ||
      ("title" in body && (typeof body.title !== "string" || body.title.length > 100)) ||
      ("avatar_url" in body && body.avatar_url !== null && (typeof body.avatar_url !== "string" || body.avatar_url.length > 2048))) {
    return NextResponse.json({ error: "Invalid profile" }, { status: 400 });
  }
  const { data, error } = await supabase.from("users").update(body).eq("id", userId).select().maybeSingle();
  if (error) return NextResponse.json({ error: "Could not update profile" }, { status: 500 });
  if (!data) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json({ user: data });
}
