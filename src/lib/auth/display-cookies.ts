import type { NextResponse } from "next/server";
import type { SystemUser } from "@/lib/app-state";
import { SESSION_MAX_AGE } from "./session";
import { cookieOpts } from "./request";

// Arayüzün okuduğu görüntüleme çerezleri (YETKİ İÇİN KULLANILMAZ; yetki hkn_session ile doğrulanır)
export function setDisplayCookies(res: NextResponse, user: SystemUser) {
  const role = user.role === "admin" ? "admin" : "staff";
  const opts = cookieOpts(SESSION_MAX_AGE, false);
  res.cookies.set("hkn_role", role, opts);
  res.cookies.set("hkn_user", user.fullName, opts);
  res.cookies.set("hkn_permissions", JSON.stringify(user.permissions || {}), opts);
}

export function clearDisplayCookies(res: NextResponse) {
  const opts = cookieOpts(0, false);
  for (const name of ["hkn_role", "hkn_user", "hkn_permissions", "hkn_user_id"]) {
    res.cookies.set(name, "", opts);
  }
}
