/**
 * The one Supabase client used in the browser (AUTH-01: Supabase Auth is the
 * only identity system).
 *
 * It reads two public values from the environment:
 * - NEXT_PUBLIC_SUPABASE_URL: the project URL;
 * - NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: the publishable (or legacy anon)
 *   key. It is meant to be public; every data rule is enforced by the backend
 *   and by row-level security, not by keeping this key secret.
 *
 * When either is missing, `getSupabase()` returns null and the app shows
 * "sign-in is not configured" instead of failing.
 *
 * The session is kept by the library in browser storage and refreshed
 * automatically. Only the backend API client reads the access token, and only
 * to send it in the Authorization header.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
  );
}

export function getSupabase(): SupabaseClient | null {
  // Pages are prerendered on the server at build time; there is no session there.
  if (typeof window === "undefined") return null;
  if (browserClient) return browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;

  browserClient = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Only email and password sign-in exists so far; no tokens are ever
      // expected in the URL, so the library should not look for any.
      detectSessionInUrl: false,
    },
  });
  return browserClient;
}

/** The current access token, or null when signed out or not configured. */
export async function currentAccessToken(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
