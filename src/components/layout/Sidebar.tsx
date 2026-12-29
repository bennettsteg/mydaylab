"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { type NavConfig, isSectionActive } from "./nav";

const linkClass = (active: boolean) =>
  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-medium transition-colors ${
    active
      ? "bg-sidebar-primary font-semibold text-sidebar-primary-foreground"
      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
  }`;

/**
 * Desktop navigation, drawn entirely from the Sub-app's `config`: brand mark, its sections and a
 * link back to the Hub. Hidden on phones (see MobileNav). It is a client component, so a Sub-app
 * mounts it from its own client wrapper (icons in a config can't cross from a server component).
 */
export function Sidebar({ config }: { config: NavConfig }) {
  const pathname = usePathname();
  const BrandIcon = config.brand.icon;
  const HubIcon = config.hub.icon;

  return (
    <aside className="sticky top-[env(safe-area-inset-top)] hidden h-[calc(100dvh-env(safe-area-inset-top))] w-58 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
      <div className="flex items-center gap-3 px-7 pt-7 pb-6">
        <span className="flex size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
          <BrandIcon className="size-4" />
        </span>
        <span className="text-lg font-bold text-foreground">{config.brand.name}</span>
      </div>
      <nav aria-label="Sections" className="flex flex-col gap-1 px-5">
        {config.sections.map((item) => {
          const active = isSectionActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={linkClass(active)}
            >
              <Icon className="size-[18px] shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <nav aria-label="Hub" className="mt-auto px-5 pb-6">
        <Link href={config.hub.href} className={linkClass(false)}>
          <HubIcon className="size-[18px] shrink-0" />
          {config.hub.label}
        </Link>
      </nav>
    </aside>
  );
}
