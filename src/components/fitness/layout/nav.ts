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
