// The cookie holds the backend's session token (a Neon Auth session). Only the backend decides whether it is still good.
export const COOKIE = "ledger_session";
const DAYS = 7; // how long Neon Auth keeps a session

export const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: DAYS * 86400 };

export const backend = () => process.env.API_BASE_URL?.replace(/\/$/, "");
