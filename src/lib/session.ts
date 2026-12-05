import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// The session guard. proxy.ts only checks that the token is genuine and unexpired; whether the
// session is still good is decided here, against the database, on every call.

/**
 * The signed-in user's id, or null when there's no session or it has been revoked: the account
 * is gone or disabled, or its sessionVersion moved on since the token was issued. A database
 * that can't answer also gives null, so the request is denied.
 *
 * For callers that answer for themselves (/login, route handlers); everything else wants
 * requireUserId().
 */
export async function verifySession(): Promise<string | null> {
  // Outside the try: Next signals dynamic rendering by throwing from here.
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { sessionVersion: true, disabled: true },
    });
    const current =
      user !== null && !user.disabled && user.sessionVersion === session.user.sessionVersion;
    return current ? userId : null;
  } catch (error) {
    console.error("Session check failed; denying the request", error);
    return null;
  }
}

/**
 * The current user's id, for pages and server actions: redirects to /login (and so runs nothing
 * after it) unless verifySession() accepts the session.
 */
export async function requireUserId(): Promise<string> {
  const userId = await verifySession();
  if (!userId) redirect("/login");
  return userId;
}
