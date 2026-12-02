import type { NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

export interface VerifiedUser {
  readonly id: string;
  readonly email: string | null;
}

/** Resolve identity from a verified Supabase access token, never from a supplied UUID. */
export async function getVerifiedUser(req: NextRequest): Promise<VerifiedUser | null> {
  const authorization = req.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return null;
  try {
    const { data, error } = await supabaseServer.auth.getUser(token);
    if (error || !data.user?.id) return null;
    return { id: data.user.id, email: data.user.email ?? null };
  } catch {
    return null;
  }
}

export async function getUserId(req: NextRequest): Promise<string | null> {
  return (await getVerifiedUser(req))?.id ?? null;
}
