# Installing MyDayLab as an app

MyDayLab is an installable PWA: it gets its own icon and opens in its own window with no browser address bar. Installing needs the app's HTTPS address ([production.md](production.md)), written `https://<your hostname>` below. Over plain HTTP the browser will not offer to install.

## iPhone / iPad (Safari)

Requires iOS or iPadOS 16.4 or later (needed for Reminders; installing itself works earlier). Installing is only possible from **Safari**, not from Chrome or Brave on iOS.

1. Open `https://<your hostname>` in Safari and sign in.
2. Tap the **Share** button (square with an arrow), scroll down, tap **Add to Home Screen**.
3. Leave the name as "MyDayLab" and tap **Add**.
4. Open MyDayLab from the new atom icon on the Home Screen. It opens full-screen without Safari's bars.

Notes:

- The status bar is translucent over the app and content is padded around the notch and home indicator.
- Open the installed app, not a Safari tab, for anything that needs notification permission (Reminders).
- To reinstall after an icon or manifest change, delete the Home Screen icon and add it again. iOS keeps the old icon otherwise.

## Windows and Linux desktop (Brave or Edge)

Both are Chromium-based and install the same way.

**Edge**

1. Open `https://<your hostname>`.
2. Menu (`...`), **Apps**, **Install this site as an app** (or click the install icon at the right end of the address bar).
3. Confirm **Install**. MyDayLab opens in its own window and gets a Start menu / app launcher entry.

**Brave**

1. Open `https://<your hostname>`.
2. Menu (hamburger), **Save and share**, **Install MyDayLab...** (or click the install icon in the address bar).
3. Confirm **Install**. MyDayLab opens in its own window.

To uninstall, use the app window's menu (`...`), **Uninstall MyDayLab**, or remove it from your OS app list.

## Reminders (push)

Once the app is installed, enable Reminders from Settings. Server keys, per-device setup, the optional Brave desktop push setting and the push verification checklist are in [push-notifications.md](push-notifications.md).

## What happens when the server is unreachable

If the installed app can't reach the server (the device is offline, or the app is down), it shows a "Can't reach MyDayLab" screen instead of a blank browser error. Tap **Try again**; the page also reloads on its own when the device reconnects. If the tunnel itself is down, Cloudflare shows its own error page instead.

The app is online-only. The service worker caches only that one offline screen. It never stores your data and there is no offline reading or editing.

## Updating the service worker

`/sw.js` is served with `Cache-Control: no-cache`, so browsers pick up a new version on the next visit. If you change `public/offline.html`, bump `OFFLINE_CACHE` in `public/sw.js` (it is `mydaylab-offline-v3` now) so installed copies drop the old page. `src/lib/pwa/service-worker.test.ts` fails until you do, and tells you which pin to update.

## Regenerating the icons

The icons are committed. After changing the logo, run `node scripts/generate-icons.mjs` (it uses `sharp`, which ships with Next) and commit the outputs in `public/icons/` and `src/app/favicon.ico`.

## Verification checklist

These need real devices and have to be done by hand. The list (iPhone install, safe areas, the offline screen, Edge and Brave desktop install, DevTools manifest check) is section 2 of [manual-verification.md](manual-verification.md), where results are recorded.
