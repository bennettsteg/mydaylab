import type { LucideIcon } from "lucide-react";

export interface NavSection {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown as its own tab in the phone bottom bar; otherwise it lives behind "More". */
  phoneTab: boolean;
  /**
   * Active only on exactly `href`, not on nested paths. Defaults to true for "/" alone; set it on
   * a Sub-app's home section when its href is a prefix of the other sections (e.g. "/fitness").
   */
  exact?: boolean;
}

/** What a Sub-app hands the shell: its brand, ordered sections and the way back to the Hub. */
export interface NavConfig {
  brand: { name: string; icon: LucideIcon };
  /** In sidebar order; the `phoneTab` ones form the phone bar, the rest sit behind "More". */
  sections: readonly NavSection[];
  hub: { href: string; label: string; icon: LucideIcon };
}

export function phoneTabs(config: NavConfig): NavSection[] {
  return config.sections.filter((s) => s.phoneTab);
}

export function moreSections(config: NavConfig): NavSection[] {
  return config.sections.filter((s) => !s.phoneTab);
}

/** True when `href`'s section should be highlighted for the current `pathname`. */
export function isNavActive(pathname: string, href: string, exact = href === "/"): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isSectionActive(pathname: string, section: NavSection): boolean {
  return isNavActive(pathname, section.href, section.exact);
}

/** True when the current page is one of the sections behind the phone "More" tab. */
export function isMoreActive(config: NavConfig, pathname: string): boolean {
  return moreSections(config).some((s) => isSectionActive(pathname, s));
}
