"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isSectionActive } from "@/components/layout/nav";
import { TabBar, tabClass } from "@/components/layout/TabBar";

import { HUB_NAV } from "./nav";

export function HubTabBar() {
  const pathname = usePathname();

  return (
    <TabBar label="Hub">
      {HUB_NAV.map((section) => {
        const active = isSectionActive(pathname, section);
        const Icon = section.icon;
        return (
          <Link
            key={section.href}
            href={section.href}
            aria-current={active ? "page" : undefined}
            className={tabClass(active)}
          >
            <Icon className="size-5" />
            <span className="w-full truncate text-center">{section.label}</span>
          </Link>
        );
      })}
    </TabBar>
  );
}
