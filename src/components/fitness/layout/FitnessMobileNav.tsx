"use client";

import { MobileNav } from "@/components/layout/MobileNav";

import { fitnessNav } from "./nav";

export function FitnessMobileNav() {
  return <MobileNav config={fitnessNav} />;
}
