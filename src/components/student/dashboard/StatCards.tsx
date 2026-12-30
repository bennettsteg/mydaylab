function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card px-5 py-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-4xl font-bold">{value}</p>
      <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}

export function StatCards({
  dueThisWeek,
  nextDueLabel,
  openCount,
  coursesWithOpenWork,
}: {
  dueThisWeek: number;
  nextDueLabel: string | null;
  openCount: number;
  coursesWithOpenWork: number;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <StatCard
        label="Due this week"
        value={dueThisWeek}
        detail={nextDueLabel ? `Next: ${nextDueLabel}` : "Nothing upcoming"}
      />
      <StatCard
        label="Open assignments"
        value={openCount}
        detail={`Across ${coursesWithOpenWork} ${coursesWithOpenWork === 1 ? "course" : "courses"}`}
      />
    </div>
  );
}
