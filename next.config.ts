import type { NextConfig } from "next";

// BUILD_ID lets the browser drop API replies saved by an older build.
const config: NextConfig = { poweredByHeader: false, redirects: async () => [{ source: "/insights", destination: "/copilot?tab=spending", permanent: false }, { source: "/funds", destination: "/portfolio?tab=funds", permanent: false }, { source: "/stocks", destination: "/portfolio?tab=stocks", permanent: false }], env: { NEXT_PUBLIC_BUILD_ID: String(Date.now()) } };
export default config;
