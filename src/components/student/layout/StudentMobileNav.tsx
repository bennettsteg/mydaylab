"use client";

import { MobileNav } from "@/components/layout/MobileNav";

import { studentNav } from "./nav";

/** The shared MobileNav configured for Student. A client component so the config's icons stay on the client. */
export function StudentMobileNav() {
  return <MobileNav config={studentNav} />;
}
