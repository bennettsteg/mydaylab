"use client";

import { Check, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatPrevious, type PreviousSet } from "@/lib/fitness/logs/prefill";
import type { SetRow } from "@/lib/fitness/logs/rows";

interface SetRowViewProps {
  row: SetRow;
  index: number;
  previous: PreviousSet | undefined;
  busy: boolean;
  error: string | null;
  onChange: (changes: Partial<Pick<SetRow, "weight" | "reps">>) => void;
  onToggle: () => void;
  onRemove: () => void;
}

/**
 * Columns: set number, Previous, weight, reps, tick (44px), remove. Compact below 360px so "82.5"
 * still fits its input on a 320px phone.
 */
export const SET_GRID =
  "grid grid-cols-[1.25rem_minmax(0,0.7fr)_minmax(3.25rem,1.1fr)_minmax(2.75rem,1fr)_2.75rem_1.75rem] items-center gap-1.5 min-[360px]:grid-cols-[1.5rem_1fr_1fr_1fr_2.75rem_1.75rem] min-[360px]:gap-2";

/** Big enough for a thumb mid-set; a ticked row is tinted so progress reads at a glance. */
/** `md:text-lg` keeps Input's own `md:text-sm` from shrinking the figures on desktop. */
const inputClass = "h-11 px-1 text-center text-lg font-semibold tabular-nums md:text-lg";
const tickedInputClass = "border-transparent bg-primary/15 dark:bg-primary/15";

export function SetRowView({
  row,
  index,
  previous,
  busy,
  error,
  onChange,
  onToggle,
  onRemove,
}: SetRowViewProps) {
  const ticked = row.setId !== null;
  const number = index + 1;
  const fieldClass = cn(inputClass, ticked && tickedInputClass);
  return (
    <li className="flex flex-col gap-1">
      <div className={SET_GRID}>
        <span className="text-center text-sm font-medium text-muted-foreground">{number}</span>
        <span
          className="truncate text-center text-xs text-muted-foreground min-[360px]:text-sm"
          aria-label="Previous"
        >
          {formatPrevious(previous)}
        </span>
        <Input
          inputMode="decimal"
          autoComplete="off"
          aria-label={`Set ${number} weight`}
          aria-invalid={error !== null && !ticked ? true : undefined}
          className={fieldClass}
          readOnly={ticked}
          value={row.weight}
          onChange={(e) => onChange({ weight: e.target.value })}
        />
        <Input
          inputMode="numeric"
          autoComplete="off"
          aria-label={`Set ${number} reps`}
          aria-invalid={error !== null && !ticked ? true : undefined}
          className={fieldClass}
          readOnly={ticked}
          value={row.reps}
          onChange={(e) => onChange({ reps: e.target.value })}
        />
        <Button
          type="button"
          size="icon-touch"
          variant={ticked ? "default" : "outline"}
          disabled={busy}
          aria-pressed={ticked}
          aria-label={ticked ? `Untick set ${number}` : `Tick set ${number} done`}
          onClick={onToggle}
        >
          <Check className="size-5" />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          disabled={busy}
          aria-label={`Remove set ${number}`}
          onClick={onRemove}
        >
          <X />
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}
