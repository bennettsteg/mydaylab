// Student moved under /student (ADR-0005). The pages that used to sit at the root redirect to their
// new home so installed apps, bookmarks and Reminders sent before the move keep working.
//
// Not listed on purpose: "/" (now the Hub) and "/settings" (now the shared Settings at the Hub
// level), which keep their paths and mean something new.

/** The first path segment of each old Student page; each may have nested paths (a Course's id). */
const MOVED_SECTIONS = ["assignments", "courses", "schedule", "calendar", "links"] as const;

export interface LegacyRedirect {
  source: string;
  destination: string;
  permanent: false;
}

/**
 * Redirects in the shape Next's `redirects()` config takes. Never permanent: a 308 would be
 * cached by the browser for good, and the destination is the only thing that should be remembered.
 * Next passes the query string through, so `/assignments?course=x` keeps its filter.
 */
export function legacyStudentRedirects(): LegacyRedirect[] {
  return MOVED_SECTIONS.map((section) => ({
    source: `/${section}/:path*`,
    destination: `/student/${section}/:path*`,
    permanent: false,
  }));
}
