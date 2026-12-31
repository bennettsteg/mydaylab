"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, SlidersHorizontal } from "lucide-react";

import { isNavActive } from "@/components/layout/nav";

const TABS = [
  { href: "/", label: "Hub", icon: LayoutGrid, exact: true },
  { href: "/settings", label: "Settings", icon: SlidersHorizontal, exact: false },
] as const;

/** The phone's bottom bar for the Hub's own pages: the same bar the Sub-apps draw. */
export function HubTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Hub"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-sidebar-border bg-sidebar pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:hidden"
    >
      {TABS.map(({ href, label, icon: Icon, exact }) => {
        const active = isNavActive(pathname, href, exact);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`relative flex flex-1 flex-col items-center gap-1 px-0.5 pt-2 pb-1.5 text-[11px] leading-none font-medium ${
              active ? "text-highlight" : "text-muted-foreground"
            }`}
          >
            <Icon className="size-5" />
            <span className="w-full truncate text-center">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
