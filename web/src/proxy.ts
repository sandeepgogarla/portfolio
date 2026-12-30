import { type NextRequest, NextResponse } from "next/server";

import { SESSION } from "@/lib/session-cookie";

/**
 * Sends people who are not signed in to the sign-in page before the admin loads. This is a courtesy,
 * not the lock: the API checks the session on every request.
 */
export function proxy({ method, nextUrl, cookies }: NextRequest) {
  // A form that was sent after the session ran out must reach its action, which gives the text back.
  if (method !== "GET" || nextUrl.pathname === "/admin/login" || cookies.has(SESSION.name)) return;
  return NextResponse.redirect(new URL("/admin/login", nextUrl));
}

export const config = { matcher: "/admin/:path*" };
