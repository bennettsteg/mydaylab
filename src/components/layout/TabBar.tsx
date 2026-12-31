import type { ReactNode } from "react";

export const tabClass = (active: boolean) =>
  `relative flex flex-1 flex-col items-center gap-1 px-0.5 pt-2 pb-1.5 text-[11px] leading-none font-medium ${
    active ? "text-highlight" : "text-muted-foreground"
  }`;

/** The phone's bottom bar, shared by every shell. Its height is `--tabbar-height` (globals.css). */
export function TabBar({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav
      aria-label={label}
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-sidebar-border bg-sidebar pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
    >
      {children}
    </nav>
  );
}
