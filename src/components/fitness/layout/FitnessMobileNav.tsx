"use client";

import { usePathname } from "next/navigation";

import { MobileNav } from "@/components/layout/MobileNav";

import { fitnessNav, isLoggingScreen } from "./nav";

export function FitnessMobileNav() {
  if (isLoggingScreen(usePathname())) return null;
  return <MobileNav config={fitnessNav} />;
}
