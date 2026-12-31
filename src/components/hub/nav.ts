import { LayoutGrid, SlidersHorizontal } from "lucide-react";

import type { NavSection } from "@/components/layout/nav";

/** The Hub's own two pages: the desktop header's links and the phone's bottom bar. */
export const HUB_NAV: readonly NavSection[] = [
  { href: "/", label: "Hub", icon: LayoutGrid, phoneTab: true, exact: true },
  { href: "/settings", label: "Settings", icon: SlidersHorizontal, phoneTab: true, exact: false },
];
