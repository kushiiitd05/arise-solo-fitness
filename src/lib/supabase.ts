import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// A valid inert URL lets the public landing page and isolated demo render without
// cloud credentials. Cloud callers must check isSupabaseConfigured first.
export const supabase = createClient(
  supabaseUrl || 'http://127.0.0.1:54321',
  supabaseAnonKey || 'preview-only-no-cloud-access',
  { auth: { persistSession: isSupabaseConfigured, autoRefreshToken: isSupabaseConfigured, detectSessionInUrl: isSupabaseConfigured } },
);
