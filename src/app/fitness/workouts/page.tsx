import { ClipboardList } from "lucide-react";

import { SectionPlaceholder } from "@/components/fitness/layout/SectionPlaceholder";
import { requireUserId } from "@/lib/session";

export default async function FitnessWorkoutsPage() {
  await requireUserId();
  return (
    <SectionPlaceholder
      title="Workouts"
      subtitle="Named lists of Exercises you do together"
      icon={ClipboardList}
      message="No workouts yet. Once you have some Exercises, build a workout like Push day from them."
    />
  );
}
