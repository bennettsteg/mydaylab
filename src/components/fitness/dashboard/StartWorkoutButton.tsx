"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { startLog } from "@/server-actions/fitness/log-actions";

/**
 * The Dashboard's prominent Start workout action: starts a freehand Workout Log dated today in
 * the Account's timezone and opens its logging screen.
 */
export function StartWorkoutButton() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  async function start() {
    setError(null);
    setStarting(true);
    try {
      const result = await startLog({});
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/fitness/log/${result.logId}`);
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" onClick={start} disabled={starting} className="h-14 w-full text-base">
        <Play data-icon="inline-start" />
        {starting ? "Starting…" : "Start workout"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
