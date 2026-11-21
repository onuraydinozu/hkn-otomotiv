import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, getFullSession } from "@/lib/auth/session";

const PUBLIC_PAGES = new Set([
  "/login",
  "/forgot-password",
  "/request-account",
  "/iade",
  "/musteri-iade",
  "/kvkk",
  "/privacy",
  "/gizlilik-politikasi",
]);

export async function updateSession(request: NextRequest) {
  const url = request.nextUrl.clone();
  const path = url.pathname;

  // API rotaları kendi yetki kontrollerini yapar; PWA/ikon dosyaları herkese açık
  if (
    path.startsWith("/api/") ||
    path.startsWith("/icon") ||
    path.startsWith("/apple-icon") ||
    path === "/manifest.webmanifest" ||
    path === "/favicon.ico" ||
    path === "/sw.js"
  ) {
    return NextResponse.next({ request });
  }

  const session = await getFullSession(request.cookies.get(SESSION_COOKIE)?.value);

  // Server Action çağrıları: geçerli oturum şart (giriş sayfası dahil her yoldan çağrılabildikleri için)
  if (request.headers.get("next-action")) {
    if (!session) {
      return NextResponse.json({ success: false, error: "Oturum gerekli" }, { status: 401 });
    }
    return NextResponse.next({ request });
  }

  const isPublic = PUBLIC_PAGES.has(path);

  if (!session) {
    if (isPublic) return NextResponse.next({ request });
    url.pathname = "/login";
    url.search = "";
    if (path !== "/") url.searchParams.set("redirectedFrom", path);
    const res = NextResponse.redirect(url);
    // Eski (imzasız) çerezleri temizle
    if (request.cookies.get("hkn_role")) {
      for (const name of ["hkn_role", "hkn_user", "hkn_permissions"]) res.cookies.set(name, "", { path: "/", maxAge: 0 });
    }
    return res;
  }

  const home = session.role === "admin" ? "/admin/inventory" : "/staff/counter";

  if (path === "/login" || path === "/") {
    url.pathname = home;
    url.search = "";
    return NextResponse.redirect(url);
  }

  if ((path.startsWith("/admin") || path.startsWith("/settings")) && session.role !== "admin") {
    url.pathname = "/staff/counter";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next({ request });
}
