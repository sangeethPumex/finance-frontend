import type { NextConfig } from "next";

// BUILD_ID lets the browser drop API replies saved by an older build.
const config: NextConfig = { poweredByHeader: false, env: { NEXT_PUBLIC_BUILD_ID: String(Date.now()) } };
export default config;
