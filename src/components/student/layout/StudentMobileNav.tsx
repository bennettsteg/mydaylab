"use client";

import { MobileNav } from "@/components/layout/MobileNav";

import { studentNav } from "./nav";

/** A client component so the config's icons stay on the client. */
export function StudentMobileNav() {
  return <MobileNav config={studentNav} />;
}
