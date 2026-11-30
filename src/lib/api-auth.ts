import type { NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

/** Resolve identity from a verified Supabase access token, never from a supplied UUID. */
export async function getUserId(req: NextRequest): Promise<string | null> {
  const authorization = req.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return null;
  try {
    const { data, error } = await supabaseServer.auth.getUser(token);
    return error ? null : data.user?.id ?? null;
  } catch {
    return null;
  }
}
