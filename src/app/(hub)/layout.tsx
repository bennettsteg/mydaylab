import Link from "next/link";
import { Atom, LayoutGrid, SlidersHorizontal } from "lucide-react";

import { requireUserId } from "@/lib/session";

const navLinkClass =
  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground";

/** The shell around the Hub and the Hub-level Settings: the MyDayLab brand and two links. */
export default async function HubLayout({ children }: { children: React.ReactNode }) {
  // The shell itself shows no data; this keeps it from rendering without a session.
  await requireUserId();

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-border px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-4 md:px-10">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-card text-foreground ring-1 ring-border">
            <Atom className="size-5" />
          </span>
          <span className="text-lg font-bold">MyDayLab</span>
        </Link>
        <nav aria-label="Hub" className="flex items-center gap-1">
          <Link href="/" className={navLinkClass}>
            <LayoutGrid className="size-4" />
            Hub
          </Link>
          <Link href="/settings" className={navLinkClass}>
            <SlidersHorizontal className="size-4" />
            Settings
          </Link>
        </nav>
      </header>
      <main className="flex min-w-0 flex-1 flex-col px-4 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))] md:px-10 md:pt-9">
        {children}
      </main>
    </div>
  );
}
