import {
  ClipboardList,
  Dumbbell,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  SlidersHorizontal,
  TrendingUp,
  Weight,
} from "lucide-react";

import type { NavConfig } from "@/components/layout/nav";

/**
 * The logging screen (`/fitness/log/<id>`) has its own pinned bar, so the tab bar steps aside there
 * on a phone. The Log page itself (`/fitness/log`) keeps it.
 */
export function isLoggingScreen(pathname: string | null): boolean {
  return pathname !== null && /^\/fitness\/log\/[^/]+\/?$/.test(pathname);
}

export const fitnessNav: NavConfig = {
  brand: { name: "Fitness", icon: Dumbbell },
  sections: [
    { href: "/fitness", label: "Dashboard", icon: LayoutDashboard, phoneTab: true, exact: true },
    { href: "/fitness/log", label: "Log", icon: ListChecks, phoneTab: true, exact: false },
    { href: "/fitness/progress", label: "Progress", icon: TrendingUp, phoneTab: true, exact: false },
    { href: "/fitness/workouts", label: "Workouts", icon: ClipboardList, phoneTab: false, exact: false },
    { href: "/fitness/exercises", label: "Exercises", icon: Weight, phoneTab: false, exact: false },
    { href: "/fitness/settings", label: "Settings", icon: SlidersHorizontal, phoneTab: false, exact: false },
  ],
  hub: { href: "/", label: "Hub", icon: LayoutGrid },
};
