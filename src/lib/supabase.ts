import { createClient } from "@supabase/supabase-js";

export const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://dlpjkbaczcgqzucwmdfp.supabase.co";
export const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRscGprYmFjemNncXp1Y3dtZGZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU3MjcyOTQsImV4cCI6MjA5MTMwMzI5NH0.iSdxPEj6LsAYejr8K-0zEIxGpi8f5jgYlqGnRT0Nd9w";

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  global: {
    fetch: (url, options) => fetch(url, { ...options, cache: "no-store" }),
  },
});

export function createAuthedSupabaseClient(accessToken?: string) {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: accessToken
        ? { Authorization: `Bearer ${accessToken}` }
        : undefined,
      fetch: (url, options) => fetch(url, { ...options, cache: "no-store" }),
    },
  });
}

export function getSupabaseBrowserClient() {
  return supabase;
}
