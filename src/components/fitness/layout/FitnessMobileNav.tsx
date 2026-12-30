"use client";

import { MobileNav } from "@/components/layout/MobileNav";

import { fitnessNav } from "./nav";

/** A client component so the config's icons stay on the client. */
export function FitnessMobileNav() {
  return <MobileNav config={fitnessNav} />;
}
