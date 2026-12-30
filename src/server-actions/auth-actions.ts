"use server";

import { AuthError, CredentialsSignin } from "next-auth";

import { signIn, signOut } from "@/lib/auth";
import { isId } from "@/lib/ids";
import { removeSubscription } from "@/lib/push/subscriptions";
import { requireUserId } from "@/lib/session";

export interface LoginState {
  error: string | null;
  username: string;
}

export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");

  try {
    await signIn("credentials", { username, password, redirectTo: "/" });
  } catch (error) {
    // A successful sign-in throws Next's redirect, which must propagate.
    if (!(error instanceof AuthError)) throw error;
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

export async function logout(endpoint?: string) {
  const userId = await requireUserId();
  if (isId(endpoint)) await removeSubscription(userId, endpoint);
  await signOut({ redirectTo: "/login" });
}
