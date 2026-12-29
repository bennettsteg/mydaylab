import { ListChecks } from "lucide-react";

import { SectionPlaceholder } from "@/components/fitness/layout/SectionPlaceholder";
import { requireUserId } from "@/lib/session";

export default async function FitnessLogPage() {
  await requireUserId();
  return (
    <SectionPlaceholder
      title="Log"
      subtitle="Record workouts and look back at past days"
      icon={ListChecks}
      message="No workouts logged yet. Create an Exercise first, then start a workout from here."
    />
  );
}
