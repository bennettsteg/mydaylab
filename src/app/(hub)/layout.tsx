import Link from "next/link";
import { Atom, LayoutGrid, SlidersHorizontal } from "lucide-react";

import { HubTabBar } from "@/components/hub/HubTabBar";
import { requireSignedIn } from "@/lib/session";

const navLinkClass =
  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground";

function Brand() {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-3">
      <span className="flex size-9 items-center justify-center rounded-lg bg-card text-foreground ring-1 ring-border">
        <Atom className="size-5" />
      </span>
      <span className="text-lg font-bold">MyDayLab</span>
    </Link>
  );
}

export default async function HubLayout({ children }: { children: React.ReactNode }) {
  await requireSignedIn();

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {/* The device's top inset is already on <body> (globals.css), so none is added here. */}
      <header className="hidden border-b border-border md:block">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-10 py-3">
          <Brand />
          {/* -mr-3 cancels the links' own padding so the last label ends on the content's edge. */}
          <nav aria-label="Hub" className="-mr-3 flex items-center gap-1">
            <Link href="/" className={navLinkClass}>
              <LayoutGrid className="size-4" />
              Hub
            </Link>
            <Link href="/settings" className={navLinkClass}>
              <SlidersHorizontal className="size-4" />
              Settings
            </Link>
          </nav>
        </div>
      </header>
      <div className="px-4 pt-3 md:hidden">
        <Brand />
      </div>
      <main className="mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col px-4 pt-7 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-10 md:py-9">
        {children}
      </main>
      <HubTabBar />
    </div>
  );
}
