import { Weight } from "lucide-react";

import { SectionPlaceholder } from "@/components/fitness/layout/SectionPlaceholder";
import { requireUserId } from "@/lib/session";

export default async function FitnessExercisesPage() {
  await requireUserId();
  return (
    <SectionPlaceholder
      title="Exercises"
      subtitle="The movements you lift"
      icon={Weight}
      message="No exercises yet. Your first Exercise, with its unit in kg or lb, is where Fitness starts."
    />
  );
}
