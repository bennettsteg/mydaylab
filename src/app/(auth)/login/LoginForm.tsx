"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login } from "@/server-actions/auth-actions";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, { error: null, username: "" });

  return (
    <form action={formAction} className="space-y-4 text-left">
      <div className="space-y-2">
        <Label htmlFor="login-username" className="font-semibold">
          Username
        </Label>
        <Input
          id="login-username"
          name="username"
          defaultValue={state.username}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          className="h-10"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="login-password" className="font-semibold">
          Password
        </Label>
        <Input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="h-10"
        />
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
