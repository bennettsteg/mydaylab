import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { auth, signOut } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { microsoftConnectionState } from "@/lib/mail/connection";
import { getProfile } from "@/lib/profile/profile";
import { listSubscriptions } from "@/lib/push/subscriptions";
import { readVapidConfig } from "@/lib/push/vapid";
import { requireUserId } from "@/lib/session";

import { EnableRemindersControl } from "./EnableRemindersControl";
import { ProfileForm } from "./ProfileForm";
import { SyncMailControl } from "./SyncMailControl";

const CONNECTION_COPY = {
  "not-connected": { label: "Not connected", dot: "bg-destructive" },
  connected: { label: "Connected", dot: "bg-success" },
  "needs-reconnect": { label: "Needs reconnecting", dot: "bg-destructive" },
} as const;

export default async function SettingsPage() {
  const userId = await requireUserId();

  const [profile, account, syncState, pushSubscriptions] = await Promise.all([
    getProfile(userId),
    prisma.account.findFirst({
      where: { userId, provider: "microsoft-entra-id" },
      select: { id: true },
    }),
    prisma.mailSyncState.findUnique({ where: { userId } }),
    listSubscriptions(userId),
  ]);
  // Read at request time (not build time) so the VAPID public key can come from the container env.
  const vapid = readVapidConfig();

  // Derived from stored state only; opening Settings never calls Microsoft.
  const connection = microsoftConnectionState({
    hasAccount: account !== null,
    needsReconnect: syncState?.needsReconnect ?? false,
  });
  const copy = CONNECTION_COPY[connection.status];

  // Sign-in state and sign-out live here because the app shell has no header.
  // Exception to the resolveUserId() rule: auth() is only used to decide between the Sign in
  // link and the Sign out button, not to identify the user.
  const session = await auth();

  // Computed here (not in the client form) so server render and hydration see the same list.
  const timeZones = Array.from(new Set(["UTC", ...Intl.supportedValuesOf("timeZone")]));

  return (
    <div className="flex max-w-3xl flex-1 flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your profile and reminder preferences
        </p>
      </div>

      <ProfileForm
        initial={{
          name: profile.name,
          program: profile.program,
          termLabel: profile.termLabel,
          timezone: profile.timezone,
          morningReminderTime: profile.morningReminderTime,
          lastChanceReminderTime: profile.lastChanceReminderTime,
          remindersEnabled: profile.remindersEnabled,
        }}
        email={account ? profile.email : null}
        timeZones={timeZones}
      />

      <section className="space-y-4 rounded-xl border border-border bg-card p-6">
        <h2 className="text-lg font-bold">Reminders on this device</h2>
        <p className="text-sm text-muted-foreground">
          Reminders are pushed to each device you enable here. Open StudyDesk on the device you
          want, from the installed app on iPhone, and press the button.
        </p>
        <EnableRemindersControl
          publicKey={vapid.ok ? vapid.publicKey : null}
          registeredEndpoints={pushSubscriptions.map((s) => s.endpoint)}
        />
        <p className="text-xs text-muted-foreground">
          {pushSubscriptions.length === 0
            ? "No devices are enabled yet."
            : `${pushSubscriptions.length} ${pushSubscriptions.length === 1 ? "device is" : "devices are"} enabled.`}
        </p>
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-card p-6">
        <h2 className="text-lg font-bold">Account</h2>
        {session ? (
          <>
            <p className="text-sm text-muted-foreground">Signed in as {session.user.name}.</p>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button type="submit" className={buttonVariants({ variant: "outline" })}>
                Sign out
              </button>
            </form>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">You&apos;re not signed in.</p>
            <Link href="/login" className={buttonVariants()}>
              Sign in
            </Link>
          </>
        )}
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-card p-6">
        <h2 className="text-lg font-bold">Microsoft account</h2>
        <p className="flex items-center gap-2 text-sm">
          <span className={`h-2.5 w-2.5 rounded-full ${copy.dot}`} />
          {copy.label}
        </p>
        {connection.status === "needs-reconnect" && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
            Microsoft stopped accepting the saved sign-in, so mail can&apos;t sync and automatic
            mail sync is paused.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          Microsoft sign-in has been replaced by the username and password login, so a Microsoft
          account can no longer be connected or reconnected.
        </p>
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-card p-6">
        <h2 className="text-lg font-bold">Mail</h2>
        <p className="text-sm text-muted-foreground">
          Mail also syncs automatically once every 24 hours. Use Sync mail to fetch your newest
          Outlook mail now.
        </p>
        {connection.status === "needs-reconnect" && (
          <p className="text-sm text-destructive">
            Automatic sync is paused.
          </p>
        )}
        <SyncMailControl
          sync={{
            lastSuccessAt: syncState?.lastSuccessAt?.toISOString() ?? null,
            lastError: syncState?.lastError ?? null,
            needsReconnect: syncState?.needsReconnect ?? false,
          }}
        />
      </section>
    </div>
  );
}
