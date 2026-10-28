import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database.types";

const safeFetch: typeof fetch = async (input, init) => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);
    if (init?.signal) {
      init.signal.addEventListener("abort", () => controller.abort());
    }
    const res = await fetch(input, { ...init, signal: controller.signal });
    clearTimeout(timeoutId);
    return res;
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        message: "Supabase offline",
        code: "OFFLINE",
        details: err?.message || "fetch failed",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }
};

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zfhmhfnamatpnuskpjiw.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_2DVbk8F8QbxYnuzSX9XCKw_f5F-Viev",
    {
      global: {
        fetch: safeFetch,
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
          } catch {
            // Server Component içinden çağrıldığında setAll göz ardı edilebilir
          }
        },
      },
    }
  );
}
