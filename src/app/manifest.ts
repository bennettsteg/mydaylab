import type { MetadataRoute } from "next";

import { THEME_BACKGROUND } from "@/lib/pwa/theme";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MyDayLab",
    short_name: "MyDayLab",
    description: "Your personal day lab: study and fitness in one place.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: THEME_BACKGROUND,
    theme_color: THEME_BACKGROUND,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
