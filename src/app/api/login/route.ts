import { NextResponse } from "next/server";
import { backend, COOKIE, cookieOptions } from "@/lib/session";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { login?: unknown; password?: unknown };
  const base = backend();
  if (!base) return fail("API_BASE_URL is not set", 500);
  try {
    const r = await fetch(`${base}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ login: body.login, password: body.password }), cache: "no-store" });
    const reply = (await r.json().catch(() => ({}))) as { token?: string; error?: string };
    if (!r.ok || !reply.token) return fail(reply.error ?? "Could not sign in", r.ok ? 502 : r.status);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE, reply.token, cookieOptions);
    return res;
  } catch {
    return fail("Could not reach the backend", 502);
  }
}
