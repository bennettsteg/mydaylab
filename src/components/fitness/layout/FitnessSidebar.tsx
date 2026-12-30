"use client";

import { Sidebar } from "@/components/layout/Sidebar";

import { fitnessNav } from "./nav";

export function FitnessSidebar() {
  return <Sidebar config={fitnessNav} />;
}
