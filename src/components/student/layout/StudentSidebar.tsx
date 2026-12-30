"use client";

import { Sidebar } from "@/components/layout/Sidebar";

import { studentNav } from "./nav";

export function StudentSidebar() {
  return <Sidebar config={studentNav} />;
}
