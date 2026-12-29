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

/** The Fitness Sub-app's navigation: six sections, three of them phone tabs, plus the Hub link. */
export const fitnessNav: NavConfig = {
  brand: { name: "Fitness", icon: Dumbbell },
  sections: [
    { href: "/fitness", label: "Dashboard", icon: LayoutDashboard, phoneTab: true, exact: true },
    { href: "/fitness/log", label: "Log", icon: ListChecks, phoneTab: true },
    { href: "/fitness/progress", label: "Progress", icon: TrendingUp, phoneTab: true },
    { href: "/fitness/workouts", label: "Workouts", icon: ClipboardList, phoneTab: false },
    { href: "/fitness/exercises", label: "Exercises", icon: Weight, phoneTab: false },
    { href: "/fitness/settings", label: "Settings", icon: SlidersHorizontal, phoneTab: false },
  ],
  hub: { href: "/", label: "Hub", icon: LayoutGrid },
};
