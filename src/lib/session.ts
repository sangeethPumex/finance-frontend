// The cookie holds the backend's session token (a row of ledger.sessions). Only the backend decides whether it is still good.
export const COOKIE = "ledger_session";
const DAYS = 7; // how long the backend keeps a session (internal/auth sessionLife)

export const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: DAYS * 86400 };

export const backend = () => process.env.API_BASE_URL?.replace(/\/$/, "");
