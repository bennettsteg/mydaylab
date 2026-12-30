import { WorkoutsView } from "@/components/fitness/workouts/WorkoutsView";
import { listExercises } from "@/lib/fitness/exercises/store";
import { listWorkouts } from "@/lib/fitness/workouts/store";
import { requireUserId } from "@/lib/session";

export default async function FitnessWorkoutsPage() {
  const userId = await requireUserId();
  const [workouts, exercises] = await Promise.all([listWorkouts(userId), listExercises(userId)]);
  return <WorkoutsView workouts={workouts} exercises={exercises.active} />;
}
