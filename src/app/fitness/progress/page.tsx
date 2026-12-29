import { TrendingUp } from "lucide-react";

import { SectionPlaceholder } from "@/components/fitness/layout/SectionPlaceholder";
import { requireUserId } from "@/lib/session";

export default async function FitnessProgressPage() {
  await requireUserId();
  return (
    <SectionPlaceholder
      title="Progress"
      subtitle="How the weight on each Exercise has changed"
      icon={TrendingUp}
      message="Nothing to chart yet. Log a workout and each Exercise's strength progress shows up here."
    />
  );
}
