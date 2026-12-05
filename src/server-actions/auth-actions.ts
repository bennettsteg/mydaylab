"use server";

import { AuthError, CredentialsSignin } from "next-auth";

import { signIn, signOut } from "@/lib/auth";
import { requireUserId } from "@/lib/session";

export interface LoginState {
  error: string | null;
  /** Handed back so a failed attempt doesn't clear the username field. */
  username: string;
}

/** The one action that can't require a session: it is how one is made. */
export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");

  try {
    await signIn("credentials", { username, password, redirectTo: "/" });
  } catch (error) {
    // A successful sign-in throws Next's redirect, which must propagate.
    if (!(error instanceof AuthError)) throw error;
    // One message for an unknown username, a wrong password and a disabled account. Anything
    // else (such as the database being unreachable) denies the login too.
    return {
      username,
      error:
        error instanceof CredentialsSignin
          ? "Incorrect username or password."
          : "Sign-in failed. Try again.",
    };
  }
  return { username, error: null };
}

export async function logout() {
  await requireUserId();
  await signOut({ redirectTo: "/login" });
}
