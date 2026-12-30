"use client";

import { Sidebar } from "@/components/layout/Sidebar";

import { studentNav } from "./nav";

/** A client component so the config's icons stay on the client. */
export function StudentSidebar() {
  return <Sidebar config={studentNav} />;
}
