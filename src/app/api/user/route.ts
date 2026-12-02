import { getUserId, getVerifiedUser } from "@/lib/api-auth";
import { NextRequest, NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabase-server";

const JOBS = ["NONE", "FIGHTER", "MAGE", "ASSASSIN", "TANK", "HEALER"];
const MAX_AVATAR_LENGTH = 2048;

const isAvatar = (value: unknown): value is string | null =>
  value === null || (typeof value === "string" && value.length <= MAX_AVATAR_LENGTH);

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
  const identity = await getVerifiedUser(req);
  if (!identity) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = identity.id;
  const body = await req.json().catch(() => null);
  if (!body || (body.id && body.id !== userId)) return NextResponse.json({ error: "Invalid user identity" }, { status: 403 });
  if (typeof body.username !== "string" || !body.username.trim() || body.username.trim().length > 30 || !JOBS.includes(body.jobClass ?? "NONE")) {
    return NextResponse.json({ error: "Invalid profile" }, { status: 400 });
  }
  const avatar = body.avatar ?? null;
  if (!isAvatar(avatar)) return NextResponse.json({ error: "Invalid avatar" }, { status: 400 });
  // A repeated registration must never reset XP, rank, or earned stat points.
  const { error } = await supabase.from("users").upsert({
    id: userId,
    username: body.username.trim(),
    email: identity.email ?? "",
    avatar_url: avatar,
    job_class: body.jobClass ?? "NONE",
  }, { onConflict: "id", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: "Could not create profile" }, { status: 500 });
  // Auth signup precreates a NONE-class row. Finish its first awakening, while a
  // repeated registration for an established hunter leaves class/progression intact.
  if (body.jobClass && body.jobClass !== "NONE") {
    const { error: awakenError } = await supabase.from("users").update({
      username: body.username.trim(), job_class: body.jobClass,
      avatar_url: avatar,
    }).eq("id", userId).eq("job_class", "NONE");
    if (awakenError) return NextResponse.json({ error: "Could not finish awakening" }, { status: 500 });
  }
  const { error: statsError } = await supabase.from("user_stats").upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
  if (statsError) return NextResponse.json({ error: "Could not initialize stats" }, { status: 500 });
  const { data, error: readError } = await supabase.from("users").select("*").eq("id", userId).maybeSingle();
  if (readError || !data) return NextResponse.json({ error: "Could not load profile" }, { status: 500 });
  return NextResponse.json({ user: data }, { status: 201 });
}

const EDITABLE_FIELDS = ["username", "avatar_url", "job_class"];
const CHOSEN_JOBS = JOBS.filter(job => job !== "NONE");

/** Validate a profile edit and return a fresh update object, or null. Titles follow the saved rank and are never client-set. */
function parseProfileEdit(body: unknown): Record<string, string | null> | null {
  if (!body || Array.isArray(body) || typeof body !== "object") return null;
  const input = body as Record<string, unknown>;
  const keys = Object.keys(input);
  if (!keys.length || keys.some(key => !EDITABLE_FIELDS.includes(key))) return null;
  if ("username" in input && (typeof input.username !== "string" || !input.username.trim() || input.username.trim().length > 30)) return null;
  if ("job_class" in input && (typeof input.job_class !== "string" || !CHOSEN_JOBS.includes(input.job_class))) return null;
  if ("avatar_url" in input && !isAvatar(input.avatar_url)) return null;
  return {
    ...("username" in input ? { username: (input.username as string).trim() } : {}),
    ...("avatar_url" in input ? { avatar_url: input.avatar_url as string | null } : {}),
    ...("job_class" in input ? { job_class: input.job_class as string } : {}),
  };
}

export async function PATCH(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const edit = parseProfileEdit(await req.json().catch(() => null));
  if (!edit) return NextResponse.json({ error: "Only username, avatar and a first class choice can be changed" }, { status: 400 });
  // A class is chosen once, at awakening: the update matches only a NONE-class row.
  const base = supabase.from("users").update(edit).eq("id", userId);
  const scoped = "job_class" in edit ? base.eq("job_class", "NONE") : base;
  const { data, error } = await scoped.select().maybeSingle();
  if (error) return NextResponse.json({ error: "Could not update profile" }, { status: 500 });
  if (!data) {
    if (!("job_class" in edit)) return NextResponse.json({ error: "User not found" }, { status: 404 });
    const { data: exists } = await supabase.from("users").select("id").eq("id", userId).maybeSingle();
    return exists
      ? NextResponse.json({ error: "Class already chosen" }, { status: 409 })
      : NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  return NextResponse.json({ user: data });
}
