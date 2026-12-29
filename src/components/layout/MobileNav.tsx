"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Ellipsis } from "lucide-react";

import { type NavConfig, isMoreActive, isSectionActive, moreSections, phoneTabs } from "./nav";

const tabClass = (active: boolean) =>
  `relative flex flex-1 flex-col items-center gap-1 px-0.5 pt-2 pb-1.5 text-[11px] leading-none font-medium ${
    active ? "text-highlight" : "text-muted-foreground"
  }`;

/**
 * Phone navigation, drawn entirely from the Sub-app's `config`: a bottom tab bar with its phone
 * tabs plus a "More" tab that opens the remaining sections and the link back to the Hub. Hidden
 * from the md breakpoint up, where the Sidebar takes over. A client component, so a Sub-app
 * mounts it from its own client wrapper (icons in a config can't cross from a server component).
 */
export function MobileNav({ config }: { config: NavConfig }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const close = () => setMoreOpen(false);
  const HubIcon = config.hub.icon;

  return (
    <div className="md:hidden">
      {moreOpen && (
        <>
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 z-20 bg-background/60"
            onClick={close}
          />
          <nav
            id="more-sections"
            aria-label="More sections"
            className="fixed inset-x-3 z-30 flex flex-col gap-1 rounded-xl border border-border bg-popover p-2 shadow-lg"
            style={{ bottom: "calc(4.25rem + env(safe-area-inset-bottom))" }}
          >
            {moreSections(config).map((item) => {
              const active = isSectionActive(pathname, item);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-popover-foreground hover:bg-accent"
                  }`}
                >
                  <Icon className="size-[18px] shrink-0" />
                  {item.label}
                </Link>
              );
            })}
            <Link
              href={config.hub.href}
              onClick={close}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-popover-foreground hover:bg-accent"
            >
              <HubIcon className="size-[18px] shrink-0" />
              {config.hub.label}
            </Link>
          </nav>
        </>
      )}

      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-sidebar-border bg-sidebar pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
      >
        {phoneTabs(config).map((item) => {
          const active = isSectionActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={close}
              aria-current={active ? "page" : undefined}
              className={tabClass(active)}
            >
              <Icon className="size-5" />
              <span className="w-full truncate text-center">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          aria-expanded={moreOpen}
          aria-controls="more-sections"
          onClick={() => setMoreOpen((open) => !open)}
          className={tabClass(moreOpen || isMoreActive(config, pathname))}
        >
          <Ellipsis className="size-5" />
          <span className="w-full truncate text-center">More</span>
        </button>
      </nav>
    </div>
  );
}
