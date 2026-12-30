"use client";

import { Sidebar } from "@/components/layout/Sidebar";

import { fitnessNav } from "./nav";

/** A client component so the config's icons stay on the client. */
export function FitnessSidebar() {
  return <Sidebar config={fitnessNav} />;
}
