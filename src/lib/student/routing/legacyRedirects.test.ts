import { describe, expect, it } from "vitest";

import { studentNav } from "@/components/student/layout/nav";

import { legacyStudentRedirects } from "./legacyRedirects";

describe("legacyStudentRedirects", () => {
  const redirects = legacyStudentRedirects();

  it("sends every old Student URL, nested paths included, to its /student equivalent", () => {
    expect(redirects.map(({ source, destination }) => [source, destination])).toEqual([
      ["/assignments/:path*", "/student/assignments/:path*"],
      ["/courses/:path*", "/student/courses/:path*"],
      ["/schedule/:path*", "/student/schedule/:path*"],
      ["/calendar/:path*", "/student/calendar/:path*"],
      ["/links/:path*", "/student/links/:path*"],
    ]);
  });

  it("is never permanent, so a browser or installed app doesn't cache the move", () => {
    expect(redirects.length).toBeGreaterThan(0);
    for (const redirect of redirects) expect(redirect.permanent).toBe(false);
  });

  it("leaves the Hub (/) and the shared Settings (/settings) where they are", () => {
    const sources = redirects.map((r) => r.source);
    expect(sources.some((s) => s === "/" || s.startsWith("/settings"))).toBe(false);
  });

  it("covers every Student section that is neither the Dashboard nor Settings", () => {
    const moved = studentNav.sections
      .map((s) => s.href)
      .filter((href) => href !== "/student" && href !== "/student/settings")
      .map((href) => href.replace(/^\/student/, ""));

    expect(redirects.map((r) => r.source.replace("/:path*", ""))).toEqual(moved);
  });
});
