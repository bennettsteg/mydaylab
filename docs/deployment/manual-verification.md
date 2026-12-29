# Manual verification checklist

**Status: not yet run** against the production stack. Every item below needs a real device, the real tunnel or the real server, so none of it could be run or checked in development. (Some tailnet checks had been ticked off against the earlier `tailscale serve` setup, which [ADR-0004](../adr/0004-public-https-through-the-hosts-tunnel.md) replaced; they say nothing about this one and were removed.) The student runs this after deploying and fills in the Result column (pass, fail, or what happened) and the date. Do not mark an item as run until you have actually done it.

Automated checks (typecheck, lint, tests, production build) do not replace any of this; they are run separately.

How to use it: work top to bottom (later sections assume the earlier setup), change **Not yet run** to **Pass** or **Fail** as you go, and write what you saw in **Result**. [production.md](production.md) describes the setup; [push-notifications.md](push-notifications.md) has a troubleshooting table.

Placeholders: `<your hostname>` is the public hostname in `AUTH_URL`; `<server-ip>` is the server's own address.

## 1. Server and tunnel

Details: [production.md](production.md).

| # | Check (what should happen) | Status | Result | Date |
| --- | --- | --- | --- | --- |
| 1.0 | **Cutover** (existing install only, [cutover.md](cutover.md)): the dump was taken before anything was migrated, the inventory comparison says `identical` (or differs only as the runbook says), and after signing in, Assignments, Courses, Links and Grades are all present and correct. | Not yet run | | |
| 1.1 | **Stack:** after `docker compose up -d`, `docker compose ps -a` shows `mydaylab` and `mydaylab-db` healthy, `worker` up, and `migrate` and `role-password` Exited (0). `docker compose logs migrate` ends with "All migrations have been successfully applied.". | Not yet run | | |
| 1.1a | **Database users:** `docker compose logs role-password` says "app_runtime password set.", and `docker compose exec worker node -e 'console.log(new URL(process.env.DATABASE_URL).username)'` prints `app_runtime`. | Not yet run | | |
| 1.2 | **Worker:** `docker compose logs worker` shows `[worker] started`, a `reminder tick` line and a `login-failure prune tick` line, and exactly one worker container is running. | Not yet run | | |
| 1.3 | **Desktop:** `https://<your hostname>` loads the login page with a valid certificate (padlock, no warning). | Not yet run | | |
| 1.4 | **Phone, on cellular:** the same URL loads in Safari with a valid certificate. | Not yet run | | |
| 1.5 | **No published ports:** `docker compose ps` lists no `->` port mapping, and from another machine `curl -m 5 http://<server-ip>:3000` fails. | Not yet run | | |
| 1.6 | **Networks:** `docker network inspect web` lists `mydaylab` and the tunnel, no other MyDayLab container, and nothing you don't trust. | Not yet run | | |
| 1.7 | **Reboot:** after restarting the VM, the site comes back by itself. | Not yet run | | |
| 1.10 | **Sign in:** after `user:create` ([accounts.md](accounts.md)), `https://<your hostname>/login` signs you in, with your existing data, on desktop and in the installed iPhone app; a wrong password shows "Incorrect username or password."; Settings, Sign out returns to the login page. | Not yet run | | |
| 1.11 | **Login required:** in a private window, `https://<your hostname>/student/assignments` lands on the login page, styled correctly. The installed app, once signed in, stays signed in after being closed and reopened. | Not yet run | | |
| 1.12 | **Revocation:** while signed in on a device, run `user:set-password` ([accounts.md](accounts.md)); the next page or action on that device goes to the login page, and the new password signs in. | Not yet run | | |
| 1.13 | **Login limits** ([accounts.md](accounts.md)): in a private window, enter a wrong password 5 times quickly, then keep trying: attempts made within the wait are refused with the same message, and the right password works again after waiting. A device already signed in is unaffected. | Not yet run | | |
| 1.13a | **Limits are per address through the tunnel:** while that address is waiting, the right password still signs in from a different network (phone on cellular). | Not yet run | | |
| 1.14 | **Data purge** (upgrades only, [external-data-purge.md](external-data-purge.md)): a database dump was taken immediately before deploying, the count query shows 0 and 0, access has been revoked externally and older backups have been checked. | Not yet run | | |

## 2. Install the app

Details: [install-pwa.md](install-pwa.md).

| # | Check (what should happen) | Status | Result | Date |
| --- | --- | --- | --- | --- |
| 2.1 | **iPhone:** Safari, Share, Add to Home Screen. The icon is the MyDayLab atom and the app opens standalone (no Safari bars). | Not yet run | | |
| 2.2 | **iPhone:** content clears the notch/Dynamic Island and the home indicator; the bottom tab bar is fully tappable. | Not yet run | | |
| 2.3 | **iPhone, offline (Airplane Mode):** opening the installed app shows the "Can't reach MyDayLab" screen. Going back online and tapping **Try again** loads the Hub. | Not yet run | | |
| 2.4 | **Edge desktop:** the install option appears and the app opens in its own window. | Not yet run | | |
| 2.5 | **Brave desktop:** the install option appears and the app opens in its own window. | Not yet run | | |
| 2.6 | **Desktop DevTools, Application tab:** the manifest shows no errors, the icons (including maskable) load, and `sw.js` is "activated and running". | Not yet run | | |
| 2.7 | **Hub after login:** signing in (desktop and the installed iPhone app) lands on the Hub at `/`: the MyDayLab atom and name, a Student tile with the graduation-cap icon and a Fitness tile that opens Fitness. Settings and Sign out are reachable from the Hub's header and Settings. | Not yet run | | |
| 2.8 | **Installed app start page:** close the installed app completely and reopen it from the home-screen icon; it opens on the Hub, even if you were last in Student. | Not yet run | | |
| 2.9 | **Student under /student:** the Student tile opens the Dashboard at `/student`; Assignments, Courses (and a Course's detail page), Schedule, Calendar, Links and Settings all work as before under `/student/...`, the active item is highlighted, and the Dashboard is highlighted only on the Dashboard. | Not yet run | | |
| 2.10 | **Back to the Hub:** the desktop sidebar has a "Hub" link and, on a phone, the "More" menu has one; both go to the Hub. | Not yet run | | |
| 2.11 | **Old URLs redirect:** `https://<your hostname>/assignments`, `/courses`, `/courses/<a course id>`, `/schedule`, `/calendar` and `/links` (signed in) each end up at the same page under `/student`, and `/assignments?course=<id>` keeps its filter. `/settings` shows Settings in the Hub's shell. In the Network tab the redirect is a 307, not a 308. | Not yet run | | |
| 2.12 | **Settings keeps its shell:** Settings opened from the Hub shows the Hub header; opened from Student it keeps Student's sidebar. The Reminder sections are headed "Student reminders". Enabling a device in one is reflected in the other. | Not yet run | | |
| 2.13 | **Fitness shell:** the Fitness tile opens `/fitness` in a slate-and-teal theme (Hub and Student keep their palettes). Desktop sidebar: Dashboard, Log, Progress, Workouts, Exercises, Settings and a Hub link, with the Fitness dumbbell brand. Phone bar: Dashboard, Log, Progress, More (Workouts, Exercises, Settings, Hub). Each section shows its empty-state placeholder; Settings opened from Fitness keeps the Fitness shell and theme. | Not yet run | | |
| 2.14 | **Fitness Workouts:** on Workouts, add a workout with a name and several exercises, reorder them with the arrows, remove one, save; the list shows them in that order. Edit and rename it; delete it after the confirmation. Archive an exercise that is in a workout on the Exercises page: it disappears from that workout, and unarchiving it does not bring it back (add it again by hand). With no exercises the page points to Exercises. | Not yet run | | |

## 3. Reminders (push)

Details: [push-notifications.md](push-notifications.md) and [worker.md](worker.md).

| # | Check (what should happen) | Status | Result | Date |
| --- | --- | --- | --- | --- |
| 3.1 | **Keys:** VAPID keys generated, in `.env`, `docker compose up -d` run; Settings no longer says push isn't set up. | Not yet run | | |
| 3.2 | **iPhone, installed app:** Settings, Enable reminders on this device, allow. Settings shows "Reminders are enabled on this device" and "1 device is enabled." | Not yet run | | |
| 3.3 | **iPhone:** Send test push. The notification arrives (with the app in the background or closed) and tapping it opens Student's Assignments page (`/student/assignments`). | Not yet run | | |
| 3.4 | **iPhone, Safari tab (not installed):** Settings explains that the installed app is required. | Not yet run | | |
| 3.5 | **iPhone:** deny the permission once (or switch it off in iOS Settings); Settings shows the blocked message with the fix. | Not yet run | | |
| 3.6 | **Receive a real Morning Reminder (iPhone):** turn the Reminders switch on in Settings, set the morning reminder time a few minutes ahead, add an Assignment due today. Within about 5 minutes after that time the phone receives "1 assignment due today" (a count, no title) and tapping it opens Assignments. No second Morning Reminder arrives the same day. | Not yet run | | |
| 3.7 | **Receive a real Last-chance Reminder (iPhone), same day as 3.6:** set the last-chance reminder time a few minutes ahead (the Assignment from 3.6 is still due today). Within about 5 minutes the phone receives "Last chance: 1 assignment due today", distinct wording from the Morning Reminder, and tapping it opens Assignments. No second Last-chance Reminder arrives the same day. | Not yet run | | |
| 3.8 | **Desktop Edge:** enable and send a test push; tapping it opens Assignments in the app window. | Not yet run | | |
| 3.9 | **Desktop Brave:** enabling fails with the Google services message until "Use Google services for push messaging" is on; it works afterwards (optional, only if you want Reminders in Brave). | Not yet run | | |
| 3.10 | **Stale device cleanup:** uninstall the app from the phone (or revoke its notification permission), then wait for the next daily Reminder from the remaining device (Send test push targets only the current device). The dead device disappears from the "devices enabled" count. | Not yet run | | |
| 3.11 | **Two accounts, one browser** (only if a second account exists): enable reminders as the first account, sign out (the first account's device count drops by one), sign in as the second and press Enable reminders on this device. It succeeds, and Send test push arrives. Sign back in as the first account: Settings offers Enable again for this browser. | Not yet run | | |
| 3.12 | **Sign-out stops Reminders on that device:** with two devices enabled, sign out on one; on the other, Settings shows 1 device enabled. Signing back in on the first offers Enable again. | Not yet run | | |

## 4. Backups

Details: [backups.md](backups.md). Nothing here has been run against Backblaze.

| # | Check (what should happen) | Status | Result | Date |
| --- | --- | --- | --- | --- |
| 4.1 | **Bucket and keys:** the bucket keeps all versions and has no lifecycle rules; `b2 key list --long` shows `studydesk-vm` with `listBuckets,listFiles,readFiles,writeFiles` and nothing else; no other Backblaze key is on the VM. | Not yet run | | |
| 4.2 | **First backup:** `restic init`, then `systemctl start mydaylab-backup.service` ends "backup complete"; `restic snapshots` shows it, `restic list locks` lists nothing, the staging folder is empty. | Not yet run | | |
| 4.3 | **The key can't delete:** with the VM's key, deleting a stored version is refused (e.g. `b2 file hide` works on a throwaway file you uploaded, `b2 rm --versions` of it is refused). Remove the throwaway file with the admin key. | Not yet run | | |
| 4.4 | **Nightly:** the next morning `systemctl list-timers mydaylab-backup.timer` shows it ran and there is a new snapshot. | Not yet run | | |
| 4.5 | **Restore test**, on the trusted machine: it passes, using only the credentials and password kept off the VM. | Not yet run | | |
| 4.6 | **Removing old backups**, on the trusted machine: `restic snapshots` and `forget --keep-within 1y --dry-run` work through `b2:` with the admin key. | Not yet run | | |
| 4.7 | **Recovery from tampering:** `rclone copy --b2-version-at` of the repository gives a local copy that passes `restic check`. | Not yet run | | |

## 5. Review items

These are not pass/fail checks but things the project asked the student to look over once: the new course detail page, the forms, the Overdue badge, the offline screen, the phone layouts, the "Unassigned (migrated)" Course (only present if you had assignments without a Course before the migration), and the generic push text.

| # | Item | Status | Notes |
| --- | --- | --- | --- |
| 5.1 | Course detail page and grade forms | Not yet reviewed | |
| 5.2 | Assignment forms and the Overdue badge | Not yet reviewed | |
| 5.3 | Offline screen | Not yet reviewed | |
| 5.4 | Phone layouts | Not yet reviewed | |
| 5.5 | "Unassigned (migrated)" Course: renamed or dropped | Not yet reviewed | |
| 5.6 | Generic push text is acceptable | Not yet reviewed | |
