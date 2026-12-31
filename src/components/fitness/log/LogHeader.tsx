import Link from "next/link";
import { ArrowLeft, Trash2 } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";

interface LogHeaderProps {
  title: string;
  /** The Log's day, already formatted. */
  day: string;
  /** Whole-workout progress; hidden until the Log has a set row. */
  ticked: number;
  total: number;
  onDelete: () => void;
}

/** A bar pinned under the notch on a phone; plain heading text on desktop. */
export function LogHeader({ title, day, ticked, total, onDelete }: LogHeaderProps) {
  return (
    <header className="sticky top-[env(safe-area-inset-top)] z-20 flex items-center gap-1 border-b border-border bg-background px-2 py-2 md:static md:border-0 md:bg-transparent md:p-0">
      <Link
        href="/fitness/log"
        aria-label="Back to the log"
        className={buttonVariants({ variant: "ghost", size: "icon-touch" })}
      >
        <ArrowLeft className="size-5" aria-hidden />
      </Link>
      <div className="min-w-0 flex-1 text-center md:text-left">
        <h1 className="truncate text-lg font-bold md:text-3xl">{title}</h1>
        <p className="text-xs text-muted-foreground md:mt-1 md:text-sm">
          {day}
          {total > 0 && ` · ${ticked} of ${total} sets done`}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-touch"
        aria-label="Delete this workout log"
        onClick={onDelete}
      >
        <Trash2 />
      </Button>
    </header>
  );
}
