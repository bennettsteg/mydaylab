import { LayoutDashboard } from "lucide-react";

import { SectionPlaceholder } from "@/components/fitness/layout/SectionPlaceholder";
import { requireUserId } from "@/lib/session";

export default async function FitnessDashboardPage() {
  await requireUserId();
  return (
    <SectionPlaceholder
      title="Dashboard"
      subtitle="Your last workout and this week at a glance"
      icon={LayoutDashboard}
      message="Nothing to show yet. Once you create an Exercise and log a workout, your last session and weekly count appear here."
    />
  );
}
