import { ExercisesView } from "@/components/fitness/exercises/ExercisesView";
import { listExercises } from "@/lib/fitness/exercises/store";
import { requireUserId } from "@/lib/session";

export default async function FitnessExercisesPage() {
  const userId = await requireUserId();
  return <ExercisesView exercises={await listExercises(userId)} />;
}
