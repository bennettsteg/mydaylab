import type { LucideIcon } from "lucide-react";

export interface NavSection {
  href: string;
  label: string;
  icon: LucideIcon;
  phoneTab: boolean;
  exact?: boolean;
}

export interface NavConfig {
  brand: { name: string; icon: LucideIcon };
  sections: readonly NavSection[];
  hub: { href: string; label: string; icon: LucideIcon };
}

export function phoneTabs(config: NavConfig): NavSection[] {
  return config.sections.filter((s) => s.phoneTab);
}

export function moreSections(config: NavConfig): NavSection[] {
  return config.sections.filter((s) => !s.phoneTab);
}

export function isNavActive(pathname: string, href: string, exact = href === "/"): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isSectionActive(pathname: string, section: NavSection): boolean {
  return isNavActive(pathname, section.href, section.exact);
}

export function isMoreActive(config: NavConfig, pathname: string): boolean {
  return moreSections(config).some((s) => isSectionActive(pathname, s));
}
