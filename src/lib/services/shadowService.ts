import { supabase } from "@/lib/supabase";
import { getAuthHeaders } from "@/lib/api-client";

export interface UserShadow {
  id: string;
  user_id: string;
  shadow_id: string;
  level: number;
  acquired_at: string;
  shadows?: {
    name: string;
    rarity: string;
    job_class: string;
    base_power: number;
    icon_url: string | null;
  }
}

export interface ExtractionOutcome {
  readonly success: boolean;
  readonly complete: boolean;
  readonly extraction_tokens: number;
  readonly shadow: { id: string; name: string; rank: string; image: string } | null;
  readonly alreadyProcessed?: boolean;
}

export type ExtractionResult =
  | { readonly ok: true; readonly data: ExtractionOutcome }
  | { readonly ok: false; readonly error: string; readonly retryable: boolean };

/** Fetch user's shadow collection */
export async function getUserShadows(userId: string): Promise<UserShadow[]> {
  if (!userId || userId === "local-user") return [];
  const { data, error } = await supabase
    .from("user_shadows")
    .select(`
      *,
      shadows (*)
    `)
    .eq("user_id", userId);

  if (error) {
    console.error("[shadowService] Error fetching shadows:", error);
    return [];
  }
  return data || [];
}

/**
 * Spend one extraction token through the server transaction. Reuse the same
 * requestId when retrying after a network failure so a token is spent once.
 */
export async function extractShadow(requestId: string): Promise<ExtractionResult> {
  try {
    const response = await fetch("/api/shadows/extract", {
      method: "POST", headers: await getAuthHeaders(), body: JSON.stringify({ requestId }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, error: typeof body.error === "string" ? body.error : "Extraction failed", retryable: response.status >= 500 };
    }
    return { ok: true, data: body as ExtractionOutcome };
  } catch (error) {
    console.error("[shadowService] extractShadow error:", error);
    return { ok: false, error: "Connection lost during extraction", retryable: true };
  }
}

/** Get all available shadows */
export async function getAvailableShadows() {
  const { data, error } = await supabase
    .from("shadows")
    .select("*");

  if (error) {
    console.error("[shadowService] Error fetching system shadows:", error);
    return [];
  }
  return data || [];
}
