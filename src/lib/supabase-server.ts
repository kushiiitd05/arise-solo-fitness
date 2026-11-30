import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

// Initialize on first cloud request, allowing a credential-free landing/demo build.
// Missing credentials fail closed; no service-role client is ever shipped to browsers.
export const supabaseServer = new Proxy({} as SupabaseClient, {
  get(_target, property) {
    if (!client) {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!url || !key) throw new Error("Supabase server credentials are not configured");
      client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    }
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
