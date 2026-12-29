"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_LOG_YEAR } from "@/lib/fitness/logs/validation";
import { startLog } from "@/server-actions/fitness/log-actions";

/**
 * Where a freehand Workout Log starts: the day (today in the Account's timezone, or an earlier
 * one to backdate) and a prominent Start button, which opens the logging screen.
 */
export function StartLogPanel({ today }: { today: string }) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStarting(true);
    try {
      const result = await startLog({ date });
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
    <form
      onSubmit={start}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-end"
    >
      <div className="flex flex-col gap-1.5 sm:w-48">
        <Label htmlFor="log-date">Date</Label>
        <Input
          id="log-date"
          type="date"
          required
          min={`${MIN_LOG_YEAR}-01-01`}
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <Button type="submit" size="lg" disabled={starting} className="sm:ml-auto">
        <Play data-icon="inline-start" />
        {starting ? "Starting…" : "Start workout"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:basis-full">
          {error}
        </p>
      )}
    </form>
  );
}
