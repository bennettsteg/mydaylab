import { notFound } from "next/navigation";

import { ProgressView } from "@/components/fitness/progress/ProgressView";
import { listExercises } from "@/lib/fitness/exercises/store";
import { getProgression } from "@/lib/fitness/progress/store";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

/**
 * Progress. `?exercise=<id>` picks the Exercise; without it the first one with logged Sets is
 * shown (else the first by name). Another account's id is a plain 404, like a missing one.
 */
export default async function FitnessProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const userId = await requireUserId();
  const { exercise: requested } = await searchParams;
  const exercises = await listExercises(userId);

  let id: string | undefined;
  if (requested !== undefined) {
    if (!isId(requested)) notFound();
    id = requested;
  } else {
    const all = [...exercises.active, ...exercises.archived];
    id = (all.find((exercise) => exercise.hasSets) ?? all[0])?.id;
  }

  const progression = id === undefined ? null : await getProgression(userId, id);
  if (id !== undefined && !progression) notFound();

  return <ProgressView exercises={exercises} progression={progression} />;
}
