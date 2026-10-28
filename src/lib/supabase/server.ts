import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database.types";

// Sunucu tarafında duraklatılmış Supabase sorgularının 2.5 - 10sn beklemesini %100 engeller (0ms)
const instantOfflineFetch: typeof fetch = async () => {
  return new Response(
    JSON.stringify({
      message: "Cloud KV Active",
      code: "OFFLINE",
      details: "Using instant Cloud KV",
    }),
    { status: 503, headers: { "Content-Type": "application/json" } }
  );
};

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zfhmhfnamatpnuskpjiw.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_2DVbk8F8QbxYnuzSX9XCKw_f5F-Viev",
    {
      global: {
        fetch: instantOfflineFetch,
      },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options as any);
            });
          } catch {}
        },
      },
    }
  );
}
