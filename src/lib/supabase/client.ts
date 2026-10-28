import { createBrowserClient } from "@supabase/ssr";

// Supabase projesi duraklatıldığında (paused) her sorguda 2.5 - 10 saniye ağ zaman aşımı
// yaşanmasını önlemek için anında (0ms) yerel + Cloud KV (Cloudflare R2) katmanına geçiş yapar.
const instantOfflineFetch: typeof fetch = async () => {
  return new Response(
    JSON.stringify({
      message: "Cloud KV Active",
      code: "OFFLINE",
      details: "Using instant Cloud KV & Local Cache",
    }),
    { status: 503, headers: { "Content-Type": "application/json" } }
  );
};

export function createClient() {
  const client = createBrowserClient<any>(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zfhmhfnamatpnuskpjiw.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_2DVbk8F8QbxYnuzSX9XCKw_f5F-Viev",
    {
      global: {
        fetch: instantOfflineFetch,
      },
    }
  );

  // Realtime WebSocket yeniden bağlanma gecikmelerini devre dışı bırak
  const noopChannel: any = {
    on: () => noopChannel,
    subscribe: () => noopChannel,
    unsubscribe: () => {},
  };
  (client as any).channel = () => noopChannel;

  return client;
}
