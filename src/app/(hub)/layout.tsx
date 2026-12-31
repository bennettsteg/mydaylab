import Link from "next/link";
import { Atom } from "lucide-react";

import { HubTabBar } from "@/components/hub/HubTabBar";
import { HUB_NAV } from "@/components/hub/nav";
import { requireSignedIn } from "@/lib/session";

const navLinkClass =
  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground";

export default async function HubLayout({ children }: { children: React.ReactNode }) {
  await requireSignedIn();

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {/* The device's top inset is already on <body> (globals.css), so none is added here. On a
          phone the header is just the brand: the pages are in the bottom bar. */}
      <header className="md:border-b md:border-border">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 pt-3 md:px-10 md:py-3">
          <Link href="/" className="flex min-h-11 items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-lg bg-card text-foreground ring-1 ring-border">
              <Atom className="size-5" />
            </span>
            <span className="text-lg font-bold">MyDayLab</span>
          </Link>
          {/* -mr-3 cancels the links' own padding so the last label ends on the content's edge. */}
          <nav aria-label="Hub" className="-mr-3 hidden items-center gap-1 md:flex">
            {HUB_NAV.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className={navLinkClass}>
                <Icon className="size-4" />
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col px-4 pt-7 pb-above-tabbar md:px-10 md:py-9">
        {children}
      </main>
      <HubTabBar />
    </div>
  );
}
