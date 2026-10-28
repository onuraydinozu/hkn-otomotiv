import { createBrowserClient } from "@supabase/ssr";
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

export function createClient() {
  return createBrowserClient<any>(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zfhmhfnamatpnuskpjiw.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_2DVbk8F8QbxYnuzSX9XCKw_f5F-Viev",
    {
      global: {
        fetch: safeFetch,
      },
    }
  );
}
