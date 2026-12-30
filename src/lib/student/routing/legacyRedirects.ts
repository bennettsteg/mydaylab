const MOVED_SECTIONS = ["assignments", "courses", "schedule", "calendar", "links"] as const;

export interface LegacyRedirect {
  source: string;
  destination: string;
  permanent: false;
}

/**
 * Never permanent: a 308 would be cached by the browser for good, and the destination is the
 * only thing that should be remembered.
 */
export function legacyStudentRedirects(): LegacyRedirect[] {
  return MOVED_SECTIONS.map((section) => ({
    source: `/${section}/:path*`,
    destination: `/student/${section}/:path*`,
    permanent: false,
  }));
}
