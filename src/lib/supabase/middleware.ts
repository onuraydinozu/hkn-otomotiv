import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  try {
    const url = request.nextUrl.clone();
    const path = url.pathname;

    // API rotalarını hiç bekletmeden doğrudan geçir (0ms)
    if (path.startsWith("/api/")) {
      return NextResponse.next({ request });
    }

    const demoRole = request.cookies.get("hkn_role")?.value;
    const isAuthenticated = Boolean(demoRole);
    const activeRole = demoRole || "staff";

    const isAuthRoute =
      path === "/login" ||
      path === "/forgot-password" ||
      path === "/request-account";
    if (!isAuthenticated && !isAuthRoute) {
      url.pathname = "/login";
      if (path !== "/") {
        url.searchParams.set("redirectedFrom", path);
      }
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

    return NextResponse.next({ request });
  } catch {
    return NextResponse.next();
  }
}
