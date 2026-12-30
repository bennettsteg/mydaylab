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

export const studentNav: NavConfig = {
  brand: { name: "Student", icon: GraduationCap },
  sections: [
    { href: "/student", label: "Dashboard", icon: LayoutDashboard, phoneTab: true, exact: true },
    { href: "/student/assignments", label: "Assignments", icon: ClipboardList, phoneTab: true },
    { href: "/student/courses", label: "Courses", icon: BookOpen, phoneTab: true },
    { href: "/student/schedule", label: "Schedule", icon: Clock, phoneTab: false },
    { href: "/student/calendar", label: "Calendar", icon: CalendarDays, phoneTab: false },
    { href: "/student/links", label: "Links", icon: Link2, phoneTab: false },
    { href: "/student/settings", label: "Settings", icon: SlidersHorizontal, phoneTab: false },
  ],
  hub: { href: "/", label: "Hub", icon: LayoutGrid },
};
