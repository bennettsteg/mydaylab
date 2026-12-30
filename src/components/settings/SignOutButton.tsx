"use client";

import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { currentEndpoint } from "@/lib/push/currentEndpoint";
import { logout } from "@/server-actions/auth-actions";

async function signOutThisDevice() {
  await logout(await currentEndpoint(navigator.serviceWorker));
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" disabled={pending}>
      Sign out
    </Button>
  );
}

export function SignOutButton() {
  return (
    <form action={signOutThisDevice}>
      <Submit />
    </form>
  );
}
