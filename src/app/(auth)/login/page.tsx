import { redirect } from "next/navigation";
import { UserRound } from "lucide-react";

import { verifySession } from "@/lib/session";

import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  // The guard, not just the token: a revoked session must see the form, not bounce back to /.
  if (await verifySession()) {
    redirect("/");
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6 rounded-xl border border-border bg-card p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
            <UserRound className="h-9 w-9 text-foreground" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">Student Dashboard</h1>
            <p className="mt-1 text-sm text-muted-foreground">Sign in to continue.</p>
          </div>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
