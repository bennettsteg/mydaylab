import { buttonVariants } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { getProfile } from "@/lib/profile/profile";
import { listSubscriptions } from "@/lib/push/subscriptions";
import { readVapidConfig } from "@/lib/push/vapid";
import { requireUserId } from "@/lib/session";
import { logout } from "@/server-actions/auth-actions";

import { EnableRemindersControl } from "./EnableRemindersControl";
import { ProfileForm } from "./ProfileForm";

export default async function SettingsPage() {
  const userId = await requireUserId();

  const [profile, { username }, pushSubscriptions] = await Promise.all([
    getProfile(userId),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { username: true } }),
    listSubscriptions(userId),
  ]);
  // Read at request time (not build time) so the VAPID public key can come from the container env.
  const vapid = readVapidConfig();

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

      <ProfileForm initial={profile} timeZones={timeZones} />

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
        <p className="text-sm text-muted-foreground">Signed in as {username}.</p>
        {/* Sign-out lives here because the app shell has no header. */}
        <form action={logout}>
          <button type="submit" className={buttonVariants({ variant: "outline" })}>
            Sign out
          </button>
        </form>
      </section>
    </div>
  );
}
