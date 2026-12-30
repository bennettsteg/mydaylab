# Push notifications (Reminders)

MyDayLab sends Reminders with Web Push, from your own server, to the devices you enable in Settings. This page covers the one-time server setup and enabling a device. This covers the delivery plumbing and the Settings test push; when the daily Reminders (a Morning Reminder and a Last-chance Reminder) are sent is described in [worker.md](worker.md).

Push needs the app's HTTPS address ([production.md](production.md)) and, on iPhone, the installed app from [install-pwa.md](install-pwa.md).

## 1. Generate the VAPID keys (once)

VAPID keys identify your server to the push services (Apple, Google, Microsoft, Mozilla). Generate one pair and **keep it stable**: every device subscription is bound to the public key it was created with. If you change the keys, all existing devices silently stop receiving pushes and each must press "Enable reminders on this device" again.

```bash
npx web-push generate-vapid-keys
# on the server, without a local checkout:
docker run --rm --network none ghcr.io/bennettsteg/mydaylab:<sha> node_modules/.bin/web-push generate-vapid-keys
```

Put the output in the `.env` next to `docker-compose.yml` (never commit it). The production stack won't start without both keys; the private key is a secret:

```
VAPID_PUBLIC_KEY="<public key>"
VAPID_PRIVATE_KEY="<private key>"
VAPID_SUBJECT="mailto:you@example.com"
```

- `VAPID_SUBJECT` must be a `mailto:` address or an `https://` URL. Apple rejects pushes with an invalid subject. If it is empty, the https `AUTH_URL` is used.
- The keys are plain server environment variables, read when a page or push is served. They are not `NEXT_PUBLIC_*` and nothing is baked into the image at build time; the public key reaches the browser through the Settings page.
- Back the keys up with the rest of your `.env`.

Both the `mydaylab` service (Settings, test push) and the `worker` service (daily digest) receive them from `docker-compose.yml`. Apply a change to `.env` with:

```bash
docker compose up -d
```

In local development, without keys the app still works; Settings says push isn't set up on the server.

## 2. Enable a device

1. Open MyDayLab on the device. On iPhone and iPad this must be the **installed Home Screen app**, not a Safari tab (iOS 16.4 or later).
2. Settings, **Reminders on this device**, **Enable reminders on this device**. Allow notifications when asked. The prompt only appears from this button press.
3. Press **Send test push**. A "MyDayLab: Test reminder" notification arrives; tapping it opens Assignments.

Each device is separate: enable it on the phone and on the laptop if you want both. **Turn off on this device** removes only that device. The Reminders checkbox in the profile section is the overall switch and keeps your device registrations.

**Signing out from Settings turns Reminders off on that device**, and `user:set-password` ([accounts.md](accounts.md)) removes every device; enable them again afterwards. A session that merely expires leaves the device registered, so it keeps receiving Reminders (a count, no titles). Before handing a browser to someone else, sign out.

**One browser holds one account's Reminders.** If another account signs in on the same browser, Settings there offers **Enable reminders on this device**. Pressing it replaces the browser's push subscription with a new one for that account, so the first account's Reminders stop arriving there; its old entry is removed the next time a push is sent to it. Until someone presses it, the first account's Reminders keep arriving. If the browser can't create the new subscription, press the button again.

If a device cannot receive pushes, Settings explains why:

| Message | Cause and fix |
| --- | --- |
| Reminders need the secure HTTPS address | Opened over plain http. Use the app's `https://` address. |
| Only work from the installed app | iPhone/iPad Safari tab. Share, Add to Home Screen, open from the Home Screen. |
| This browser can't receive push notifications | Browser without Web Push (or iOS older than 16.4). |
| Notifications are blocked | Permission was denied. iPhone: Settings, Notifications, MyDayLab. Desktop: site settings next to the address bar. Reload afterwards. |
| Push isn't set up on the server | VAPID keys are missing or the subject is invalid (step 1). |

## Brave desktop (optional)

Brave disables push through Google's service by default, so enabling reminders in Brave fails with a "push service" message. To use Reminders in Brave desktop, turn on **Settings, Privacy and security, Use Google services for push messaging** and restart Brave. Edge and Chrome need nothing. Skip it if you only want Reminders on your phone.

## Stale devices clean themselves up

When a push service answers 404 or 410 (the device uninstalled the app, revoked permission, or the subscription expired), the server deletes that device's row. Other failures (a push service outage, a network error) keep the row and are retried on the next send.

## Sending from code

The worker's daily Reminders use `sendPushToUser(userId, payload)` and the Settings test push uses `sendPushToDevice(userId, endpoint, payload)`, both in `src/lib/push/send.ts`. The first pushes to every device the user enabled, deletes the ones the push service reports gone, never throws for a delivery problem, and returns `{ sent, removed, failed, error? }`. Build the payload with `buildMorningReminderPayload(count)` or `buildLastChanceReminderPayload(count)` from `src/lib/push/payload.ts`: generic and count-only, so no assignment titles pass through Apple's relay, and tapping opens `/student/assignments`.

## Manual verification checklist

Real push delivery needs real devices and can't be automated. The list (keys, enabling the iPhone and desktop, the test push, the blocked and Safari-tab messages, receiving a real Morning and Last-chance Reminder, Brave, stale device cleanup) is section 3 of [manual-verification.md](manual-verification.md), where results are recorded.
