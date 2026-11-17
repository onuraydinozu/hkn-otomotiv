import { NextResponse } from "next/server";
import { SESSION_COOKIE, PENDING_COOKIE } from "@/lib/auth/session";
import { cookieOpts } from "@/lib/auth/request";
import { clearDisplayCookies } from "@/lib/auth/display-cookies";

export const dynamic = "force-dynamic";

export async function POST() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE, "", cookieOpts(0));
  res.cookies.set(PENDING_COOKIE, "", cookieOpts(0));
  clearDisplayCookies(res);
  return res;
}
