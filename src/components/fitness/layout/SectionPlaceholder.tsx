import type { LucideIcon } from "lucide-react";

/**
 * The empty state a Fitness section shows until its real screen is built: a heading, what the
 * section will do, and a hint at the first step. Later tickets replace the pages that use it.
 */
export function SectionPlaceholder({
  title,
  subtitle,
  icon: Icon,
  message,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  message: string;
}) {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      <section className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Icon className="size-6" />
        </span>
        <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      </section>
    </div>
  );
}
