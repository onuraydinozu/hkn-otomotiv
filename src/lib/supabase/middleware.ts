import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database.types";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://fallback-url.supabase.co";
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "fallback_anon_key";

  const supabase = createServerClient<Database>(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options as any)
          );
        },
      },
    }
  );

  // Oturumu doğrula (Supabase auth veya yerel demo rolü)
  const demoRole = request.cookies.get("hkn_role")?.value;
  let user = null;
  try {
    const authRes = await supabase.auth.getUser();
    user = authRes.data.user;
  } catch {
    // Supabase bağlantısı yoksa demoRole kullanılır
  }

  const isAuthenticated = Boolean(user || demoRole);
  const activeRole = demoRole || user?.app_metadata?.role || user?.user_metadata?.role || "staff";

  const url = request.nextUrl.clone();
  const path = url.pathname;

  // 1. Korumalı Rota Kontrolü: Sistem sadece personele ve yöneticilere açıktır.
  const isAuthRoute = path === "/login";
  if (!isAuthenticated && !isAuthRoute) {
    url.pathname = "/login";
    if (path !== "/") {
      url.searchParams.set("redirectedFrom", path);
    }
    return NextResponse.redirect(url);
  }

  // 2. Giriş yapmış kullanıcıyı /login veya / sayfasından yetkisine göre panele yönlendir
  if (isAuthenticated && (isAuthRoute || path === "/")) {
    url.pathname = activeRole === "admin" ? "/admin/inventory" : "/staff/counter";
    return NextResponse.redirect(url);
  }

  // 3. RBAC - Yetki Kontrolü
  if (path.startsWith("/admin") && activeRole !== "admin") {
    url.pathname = "/staff/counter"; // Yetkisiz giriş ise tezgaha yönlendir
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
