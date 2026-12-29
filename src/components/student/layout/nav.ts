import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  Clock,
  GraduationCap,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  SlidersHorizontal,
} from "lucide-react";

import type { NavConfig } from "@/components/layout/nav";

/** The Student Sub-app's navigation: seven sections, three of them phone tabs, plus the Hub link. */
export const studentNav: NavConfig = {
  brand: { name: "Student", icon: GraduationCap },
  sections: [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, phoneTab: true },
    { href: "/assignments", label: "Assignments", icon: ClipboardList, phoneTab: true },
    { href: "/courses", label: "Courses", icon: BookOpen, phoneTab: true },
    { href: "/schedule", label: "Schedule", icon: Clock, phoneTab: false },
    { href: "/calendar", label: "Calendar", icon: CalendarDays, phoneTab: false },
    { href: "/links", label: "Links", icon: Link2, phoneTab: false },
    { href: "/settings", label: "Settings", icon: SlidersHorizontal, phoneTab: false },
  ],
  hub: { href: "/", label: "Hub", icon: LayoutGrid },
};
