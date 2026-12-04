import { NextResponse, type NextRequest } from "next/server";
import { COOKIE } from "@/lib/session";

// Only sends people without a session to the login page; the backend checks the session on every call.
export function middleware(req: NextRequest) {
  if (req.cookies.get(COOKIE)?.value) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/((?!_next/|favicon.ico|login|login-bg.jpg|api/login|manifest.webmanifest|sw.js|pwa-icon|apple-icon|catalyst-.*svg).*)"] };
