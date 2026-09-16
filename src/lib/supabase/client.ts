import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database.types";

export function createClient() {
  return createBrowserClient<any>(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://fallback-url.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "fallback_anon_key"
  );
}
