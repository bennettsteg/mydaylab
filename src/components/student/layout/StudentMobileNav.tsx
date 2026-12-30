"use client";

import { MobileNav } from "@/components/layout/MobileNav";

import { studentNav } from "./nav";

export function StudentMobileNav() {
  return <MobileNav config={studentNav} />;
}
