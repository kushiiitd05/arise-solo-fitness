import { getUserId } from "@/lib/api-auth";
import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Spends one extraction token on one attempt. Token check, unowned-shadow
 * draw, success roll and insert all run in public.extract_shadow with the
 * hunter row locked; a repeated requestId returns the saved outcome.
 */
export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const requestId = body?.requestId;
  if (typeof requestId !== "string" || !UUID.test(requestId)) {
    return NextResponse.json({ error: "Invalid extraction request" }, { status: 400 });
  }
  const { data, error } = await supabaseServer.rpc("extract_shadow", { p_user_id: userId, p_request_id: requestId.toLowerCase() });
  if (error) {
    const status = error.code === "P0002" ? 404 : error.code === "22023" ? 400 : 500;
    if (status === 500) console.error("[shadows/extract] Transaction failed:", error);
    return NextResponse.json({ error: status === 500 ? "Could not extract shadow" : error.message }, { status });
  }
  return NextResponse.json(data);
}
