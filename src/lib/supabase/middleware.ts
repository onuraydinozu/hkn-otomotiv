import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database.types";

export async function updateSession(request: NextRequest) {
  try {
    let supabaseResponse = NextResponse.next({
      request,
    });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zfhmhfnamatpnuskpjiw.supabase.co";
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_2DVbk8F8QbxYnuzSX9XCKw_f5F-Viev";

    // Eğer ortam değişkenleri girilmemişse hiç Supabase'e bağlanmaya çalışma, direkt demo role geç
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
      const demoRole = request.cookies.get("hkn_role")?.value;
      const isAuthenticated = Boolean(demoRole);
      const activeRole = demoRole || "staff";

      const url = request.nextUrl.clone();
      const path = url.pathname;

      if (!isAuthenticated && path !== "/login") {
        url.pathname = "/login";
        return NextResponse.redirect(url);
      }
      if (isAuthenticated && (path === "/login" || path === "/")) {
        url.pathname = activeRole === "admin" ? "/admin/inventory" : "/staff/counter";
        return NextResponse.redirect(url);
      }
      if (path.startsWith("/admin") && activeRole !== "admin") {
        url.pathname = "/staff/counter";
        return NextResponse.redirect(url);
      }
      return supabaseResponse;
    }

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

    const demoRole = request.cookies.get("hkn_role")?.value;
    let user = null;
    try {
      const authRes = await supabase.auth.getUser();
      user = authRes.data.user;
    } catch {
      // Ignore
    }

    const isAuthenticated = Boolean(user || demoRole);
    const activeRole = demoRole || user?.app_metadata?.role || user?.user_metadata?.role || "staff";

    const url = request.nextUrl.clone();
    const path = url.pathname;

    const isAuthRoute = path === "/login";
    if (!isAuthenticated && !isAuthRoute) {
      url.pathname = "/login";
      if (path !== "/") {
        url.searchParams.set("redirectedFrom", path);
      }
      return NextResponse.redirect(url);
    }

    if (isAuthenticated && (isAuthRoute || path === "/")) {
      url.pathname = activeRole === "admin" ? "/admin/inventory" : "/staff/counter";
      return NextResponse.redirect(url);
    }

    if (path.startsWith("/admin") && activeRole !== "admin") {
      url.pathname = "/staff/counter";
      return NextResponse.redirect(url);
    }

    return supabaseResponse;
  } catch (error) {
    // Tüm hataları yut, sistemi çökertme
    console.error("Middleware error:", error);
    return NextResponse.next();
  }
}
