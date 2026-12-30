import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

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

export async function requireUserId(): Promise<string> {
  const userId = await verifySession();
  if (!userId) redirect("/login");
  return userId;
}

export async function requireSignedIn(): Promise<void> {
  await requireUserId();
}
