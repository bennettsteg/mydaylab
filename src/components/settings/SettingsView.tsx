import { prisma } from "@/lib/db";
import { getProfile } from "@/lib/profile/profile";
import { listSubscriptions } from "@/lib/push/subscriptions";
import { readVapidConfig } from "@/lib/push/vapid";

import { EnableRemindersControl } from "./EnableRemindersControl";
import { ProfileForm } from "./ProfileForm";
import { SignOutButton } from "./SignOutButton";

/**
 * The Settings page's contents. Settings is shared by every Sub-app and mounted under each shell
 * (the Hub's, Student's and, later, Fitness's), so this is not a route itself: each mount's page
 * calls `requireUserId()` and passes the id in.
 */
export async function SettingsView({ userId }: { userId: string }) {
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
        <h2 className="text-lg font-bold">Student reminders on this device</h2>
        <p className="text-sm text-muted-foreground">
          Student Reminders (Assignments due today) are pushed to each device you enable here.
          They don&apos;t apply to Fitness. Open MyDayLab on the device you want, from the
          installed app on iPhone, and press the button.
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
        <SignOutButton />
      </section>
    </div>
  );
}
