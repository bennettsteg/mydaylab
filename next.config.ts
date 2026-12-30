import type { NextConfig } from "next";

import { legacyStudentRedirects } from "./src/lib/student/routing/legacyRedirects";

const nextConfig: NextConfig = {
  output: "standalone",
  async redirects() {
    return legacyStudentRedirects();
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        source: "/offline.html",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
};

export default nextConfig;
