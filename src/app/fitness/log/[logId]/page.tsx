import { notFound } from "next/navigation";

import { LoggingScreen } from "@/components/fitness/log/LoggingScreen";
import { listExercises } from "@/lib/fitness/exercises/store";
import { getLog, getPreviousSets } from "@/lib/fitness/logs/store";
import { isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

/** The logging screen for one Workout Log; another account's id is a plain 404. */
export default async function FitnessLogDetailPage({
  params,
}: {
  params: Promise<{ logId: string }>;
}) {
  const userId = await requireUserId();
  const { logId } = await params;
  if (!isId(logId)) notFound();

  const [log, exercises] = await Promise.all([getLog(userId, logId), listExercises(userId)]);
  if (!log) notFound();

  const previous =
    (await getPreviousSets(
      userId,
      log.id,
      log.exercises.map((e) => e.exerciseId),
    )) ?? {};

  return (
    <LoggingScreen key={log.id} log={log} exercises={exercises.active} initialPrevious={previous} />
  );
}
