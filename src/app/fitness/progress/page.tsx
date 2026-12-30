import { notFound } from "next/navigation";

import { ProgressView } from "@/components/fitness/progress/ProgressView";
import { listExercises } from "@/lib/fitness/exercises/store";
import { defaultProgressExerciseId } from "@/lib/fitness/progress/defaultExercise";
import { getProgression } from "@/lib/fitness/progress/store";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

export default async function FitnessProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const userId = await requireUserId();
  const { exercise: requested } = await searchParams;
  const exercises = await listExercises(userId);

  if (requested !== undefined && !isId(requested)) notFound();
  const id = requested ?? defaultProgressExerciseId(exercises);

  const progression = id === undefined ? null : await getProgression(userId, id);
  if (id !== undefined && !progression) notFound();

  return <ProgressView exercises={exercises} progression={progression} />;
}
