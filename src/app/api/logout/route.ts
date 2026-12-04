import { NextResponse, type NextRequest } from "next/server";
import { backend, COOKIE } from "@/lib/session";

export async function POST(req: NextRequest) {
  const token = req.cookies.get(COOKIE)?.value, base = backend();
  // Signing out of this browser must work even when the backend is away; the session then runs out by itself.
  if (token && base) await fetch(`${base}/auth/logout`, { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE);
  return res;
}
