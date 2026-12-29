import type { NextConfig } from "next";

import { legacyStudentRedirects } from "./src/lib/student/routing/legacyRedirects";

const nextConfig: NextConfig = {
  output: "standalone",
  // Student moved under /student (ADR-0005); the old URLs keep working, temporarily.
  async redirects() {
    return legacyStudentRedirects();
  },
  async headers() {
    return [
      {
        // The service worker is a static file in public/ (the standalone Docker image copies
        // public/ next to server.js, so it is served from /sw.js). Browsers must never serve it
        // from the HTTP cache, or an updated worker would not be picked up.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        // The worker precaches this page on install; make sure it fetches the current copy.
        source: "/offline.html",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
};

export default nextConfig;
