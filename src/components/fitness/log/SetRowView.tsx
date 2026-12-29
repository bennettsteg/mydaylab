"use client";

import { Check, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrevious, type PreviousSet } from "@/lib/fitness/logs/prefill";
import type { SetRow } from "@/lib/fitness/logs/rows";

interface SetRowViewProps {
  row: SetRow;
  /** 0-based; shown as the Set number from 1. */
  index: number;
  /** The same-numbered Set last time, if there was one. */
  previous: PreviousSet | undefined;
  busy: boolean;
  error: string | null;
  onChange: (changes: Partial<Pick<SetRow, "weight" | "reps">>) => void;
  onToggle: () => void;
  onRemove: () => void;
}

/** The columns every Set row and the header above them share. */
export const SET_GRID = "grid grid-cols-[1.75rem_1fr_1fr_1fr_2.25rem_1.75rem] items-center gap-2";

/**
 * One Set row: its number, the Previous column (last time's weight and reps for that Set number),
 * weight, reps and the tick. A ticked row is a saved Set and its fields are read-only; untick to change it.
 */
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
  return (
    <li className="flex flex-col gap-1">
      <div className={SET_GRID}>
        <span className="text-center text-sm font-medium text-muted-foreground">{number}</span>
        <span className="truncate text-center text-sm text-muted-foreground" aria-label="Previous">
          {formatPrevious(previous)}
        </span>
        <Input
          inputMode="decimal"
          autoComplete="off"
          aria-label={`Set ${number} weight`}
          aria-invalid={error !== null && !ticked ? true : undefined}
          className="text-center"
          readOnly={ticked}
          value={row.weight}
          onChange={(e) => onChange({ weight: e.target.value })}
        />
        <Input
          inputMode="numeric"
          autoComplete="off"
          aria-label={`Set ${number} reps`}
          aria-invalid={error !== null && !ticked ? true : undefined}
          className="text-center"
          readOnly={ticked}
          value={row.reps}
          onChange={(e) => onChange({ reps: e.target.value })}
        />
        <Button
          type="button"
          size="icon"
          variant={ticked ? "default" : "outline"}
          disabled={busy}
          aria-pressed={ticked}
          aria-label={ticked ? `Untick set ${number}` : `Tick set ${number} done`}
          onClick={onToggle}
        >
          <Check />
        </Button>
        <Button
          type="button"
          size="icon-xs"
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
