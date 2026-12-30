import { notFound } from "next/navigation";

import { LoggingScreen } from "@/components/fitness/log/LoggingScreen";
import { listExercises } from "@/lib/fitness/exercises/store";
import { getLog, getPreviousSets } from "@/lib/fitness/logs/store";
import { asId, isId } from "@/lib/ids";
import { requireUserId } from "@/lib/session";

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
      logId,
      log.exercises.map((e) => asId(e.exerciseId)),
    )) ?? {};

  return (
    <LoggingScreen key={log.id} log={log} exercises={exercises.active} initialPrevious={previous} />
  );
}
