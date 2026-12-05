# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this is

A personal, single-user student dashboard for manually-entered courses, assignments, grades and links, with a home-page Dashboard (summary cards, next-due assignments, this-week strip, courses with Current Grade, header search). Built for self-hosting via Docker on a home server. Not multi-tenant, not designed for other users.

The overhaul is built: manual-only assignments with Blackboard sync removed (ADR-0001), and an installable PWA served over tailnet-only HTTPS with Web Push Reminders (ADR-0003). ADR-0002 is superseded: the app reads nothing from outside services (issue #25). Domain language is in `CONTEXT.md` and decisions are in `docs/adr/`; operations (deploying, installing, push, the worker, migrations, the manual verification checklist) are in `docs/deployment/`, linked from `README.md`. Where this file and an ADR disagree about intent, the ADR wins; where they disagree about what the code does, this file wins.

## Commands

```bash
npm run dev              # Next.js dev server (Turbopack)
npm run build             # production build (also runs tsc)
npm run typecheck          # tsc --noEmit
npm run lint               # eslint
npm run test                # vitest run (all tests, needs a database - see below)
npm run test:unit            # vitest run, excluding live-database tests (what CI runs; no database needed)
npx vitest run path/to/file.test.ts   # single test file
```

### Local database (no Docker on this dev machine)

There is normally no Docker available in the dev sandbox, and this repo's `docker-compose.yml` doesn't define a Postgres service anyway (see Docker below), so local iteration uses Prisma's own dev server:

```bash
npx prisma dev -d          # starts a local Postgres on 127.0.0.1:51214 (matches DATABASE_URL in .env)
npx prisma dev ls           # check if it's running
```

This local server **cannot create a shadow database**, so `prisma migrate dev` fails against it (`P1017`/`Can't reach database server` style errors are usually just this server not running — restart it). For local schema iteration use `npx prisma db push` instead. Real migration files (`prisma/migrations/`) are still required for deployment and are applied there via `prisma migrate deploy`, which doesn't need a shadow DB and works fine.

Killing background Node processes (e.g. `taskkill //IM node.exe //F`) also kills this dev Postgres — restart it before testing again.

Roughly a quarter of the test files are live-database tests (they import `prisma`; under `src/lib/{accounts,assignments,courses,grades,profile,push,reminders}/`, plus `src/lib/auth.integration.test.ts` and `src/lib/session.integration.test.ts`, which sign in through the real Auth.js handlers; `vitest.config.ts` inlines `next-auth` so it can be imported), named `*.integration.test.ts` so `npm run test:unit` (and CI) can exclude them. They need `DATABASE_URL` pointing at a database with every migration applied (`npx prisma migrate deploy`), use fixed test user ids and delete their own rows, and `vitest.config.ts` runs files serially because the dev server can't serve concurrent connections. Run them against a scratch database (e.g. a separate named instance, `npx prisma dev -n <name> -d`, with `DATABASE_URL` set in the shell; dotenv doesn't override an existing variable), never one holding real data: the reminder tick test also queries every user with Reminders on.

## Architecture

### Prisma 7 specifics (this is not the Prisma you remember)

- Generator is `prisma-client` (not `prisma-client-js`), output goes to `src/generated/prisma` (gitignored, regenerated via `npx prisma generate` — never hand-edit it).
- **The generated `PrismaClient` requires a driver adapter** — there is no more "just pass a connection string" constructor. See `src/lib/db.ts`: it must be constructed as `new PrismaClient({ adapter: new PrismaPg({ connectionString }) })`. Passing `datasourceUrl` or `datasources` throws a validation error.
- Datasource URL for the CLI (migrate/db push) lives in `prisma.config.ts`, not in `prisma/schema.prisma`'s `datasource` block — the schema block just declares the provider.
- Some models are unused leftovers: Account/Session/VerificationToken (the removed Auth.js Prisma adapter; don't add adapter-based auth back), and `NotificationItem` / `MailSyncState`. Dropping them is a separate, later change; don't read or write them. `User.email`, `emailVerified` and `image` are unused too.

### Migrations

SQL files in `prisma/migrations/`, written by hand or derived from the schema (no `migrate dev` locally, see above) and checked with `prisma migrate deploy` against a scratch database. The `migrate` compose service runs `prisma migrate deploy` on every `docker compose up`, and `app` and `worker` wait for it, so a new migration reaches production the moment the stack is rebuilt. Never edit a migration that has shipped. Prefer additive migrations (new nullable column or defaulted column, new table); a destructive one must tell the operator to back up first and ship a doc in `docs/deployment/`. There are two: `20261026000000_assignment_model`, which converts and drops the old `CalendarEvent` data (`assignment-migration.md`), and `20261204000300_purge_external_account_data`, which irreversibly empties `Account` and `NotificationItem` (`external-data-purge.md`).

### Owner accounts (`cli/account.ts`, `src/lib/accounts/`)

Credentials (`User.username`, `passwordHash`, `sessionVersion`, `disabled`) are set only by the `cli/account.ts` CLI tool, run directly with `tsx` (`npx tsx cli/account.ts user:create <username>`, plus `user:set-password` / `user:disable` / `user:enable`) — never over HTTP. It is deliberately not imported by any Next.js page, server action, or route handler; the login flow only reads these fields (see Auth). No subcommand takes a password as an argument; each prompts for it interactively without echoing to the terminal. Passwords are hashed with Argon2id via `@node-rs/argon2` (`src/lib/accounts/password.ts`), sized for a 512MB memory budget. `user:create`'s first-ever run bootstraps the existing User row, the one with the most Courses (then Links) if there are several (`src/lib/accounts/store.ts`'s `bootstrapOwner`, which refuses to run again once any user has credentials); later runs insert a genuinely new row (`createAccount`). `setPassword`/`disableAccount`/`enableAccount` each increment `sessionVersion`, which revokes the account's existing sessions at their next request (the guard compares it, see Auth). Operator guide: `docs/deployment/accounts.md`.

### Database role (`prisma/migrations/20261204000000_app_runtime_role`)

A least-privilege `app_runtime` Postgres role (`LOGIN`, no superuser/createdb/createrole/bypassrls, no password in the migration) can `SELECT/INSERT/UPDATE/DELETE` on every table and `USAGE/SELECT` on every sequence, including ones created by later migrations (via `ALTER DEFAULT PRIVILEGES FOR ROLE CURRENT_USER`, where `CURRENT_USER` is whichever role runs `prisma migrate deploy`). It owns nothing — ownership stays with the migration role. Nothing yet connects as this role; `DATABASE_URL` for the app/worker is switched to it in a later ticket.

### Auth (`src/lib/auth.ts`)

NextAuth v5 (`next-auth@beta`), a single **Credentials** provider (username and password), **`jwt` session strategy, no database adapter**. The session is an encrypted cookie carrying the user id (`sub`) and the account's `sessionVersion` at sign-in, both exposed on `session.user`. Changing `AUTH_SECRET` therefore signs every session out, which is the documented "log out everywhere" procedure (`docs/deployment/accounts.md`). There is no OAuth.

The credential check is `authenticate()` in `src/lib/accounts/login.ts`. Every attempt does exactly one Argon2 verify (against a fixed dummy hash when there's no such account), and an unknown username, a wrong password and a disabled account all return `null`, so the answer and its timing don't reveal which usernames exist. Keep it that way: don't short-circuit before the verify, and if the parameters in `password.ts` change, regenerate the dummy hash (`login.test.ts` fails if they differ). The `/login` page (`src/app/(auth)/login/`) posts to `src/server-actions/auth-actions.ts`; sign-out (the `logout` action) is in Settings. A failure that isn't bad credentials (database unreachable) also denies the login.

**Attempt limits** (`src/lib/accounts/rateLimit.ts`) are applied inside `authenticate()`, so the form's action and a direct post to `/api/auth/callback/credentials` share them. `limiter.admit(ip, username)` runs before the user lookup and any Argon2; a refused attempt returns `null`, which looks exactly like a wrong password. The IP is the `CF-Connecting-IP` header (`clientIp()`), never the socket address; requests without it are all counted as one address, `unknown` (which is every request under `tailscale serve`). From the 5th failure within 15 minutes an IP waits 1s, doubling, capped at 5 minutes; 20 failures within an hour deny a username for 15 minutes. Existing sessions are never affected. Counters are `LoginFailure` rows (username stored as SHA-256, unknown usernames included, no relation to `User`): admitting writes the row up front, success deletes that (IP, username) pair's rows, a refused attempt writes nothing. Admissions are serialized in-process so a simultaneous burst can't all pass before any is counted, and `verifyPassword` runs at most 4 at once; both queues are `processSemaphore` (`semaphore.ts`, held on `globalThis` because Next may load a module twice). This **assumes one app process**. A storage error throws, so the login is denied. The worker prunes old rows hourly (`pruneLoginFailures`).

**Everything requires a session**, checked in two layers:

- `src/proxy.ts` (Next 16's name for `middleware.ts`) is the coarse check on every request: is there a session token this server issued that hasn't expired? No database. Without one, a GET/HEAD page request is redirected to `/login`; anything under `/api/` or with another method (server actions, form posts) gets a 401. The only exceptions are `/login`, `/api/auth/*`, `/api/health`, `/sw.js`, `/manifest.webmanifest`, `/offline.html`, `/favicon.ico`, `/icons/*` and `/_next/static/*` (the login page's own assets). A new public file must be added to that list. It tests `request.auth.user.id`, not `request.auth`, because a misconfigured Auth.js (no `AUTH_SECRET`) yields an error object there.
- `src/lib/session.ts` is the guard that decides. `verifySession()` returns the user id, or `null` when there is no session, the account is gone or `disabled`, the token's `sessionVersion` differs from the account's, **or the database check fails** (fail closed). `requireUserId()` is the same but redirects to `/login`. It queries on every call (deliberately not cached). **Every page, layout and server action calls `requireUserId()` before doing anything else** (`login` is the sole exception); a route handler that serves user data would call `verifySession()` and answer 401 itself (there is none today: the two handlers are the public ones). Don't use `auth()` to decide who the user is, and don't rely on the proxy: it passes revoked sessions, and a server action can be posted to a public path. `/login` uses `verifySession()` to bounce signed-in visitors, so a revoked session sees the form instead of looping. `src/lib/session.test.ts` sweeps every page and action file for the redirect.

**Expiry:** sessions last 30 days (Auth.js default) and roll. Server components can't set cookies, so the proxy is what re-issues the cookie, on GET/HEAD requests only; on other methods it strips `set-cookie` so it can't compete with the sign-out action clearing it.

There is no local fallback user any more: nothing creates a `User` row on a visit, and a fresh install is unusable until `cli/account.ts user:create`. The first `user:create` puts credentials on the existing row, so data entered before the login existed belongs to the owner account. The worker has no session and must not import `session.ts` or `auth.ts`.

The network boundary is still in place in addition to the login: in `docker-compose.yml` the `app` service publishes port 3000 on `127.0.0.1` only. Other devices reach it exclusively through host-installed Tailscale's `tailscale serve`, which is tailnet-only HTTPS and never Funnel (ADR-0003; setup is in `docs/deployment/tailnet-https.md`). Don't widen that port binding. When deployed, `AUTH_URL` is the `https://<host>.<tailnet>.ts.net` address. Setting `AUTH_URL` also implies Auth.js `trustHost`.

### Assignments, Courses and grades

Blackboard iCal sync has been removed (ADR-0001): no feed fetching, parsing, sync route/action, worker job, or `node-ical` dependency. The old `CalendarEvent` table and its enums are gone, replaced by `Assignment` (title, optional notes, required `courseId`, `dueAt` instant, `createdAt`; cascades from both `Course` and `User`). Migration `20261026000000_assignment_model` converted the old rows, attaching course-less ones to a Course named "Unassigned (migrated)"; see `docs/deployment/assignment-migration.md`. Complete deletes the row (after a confirmation dialog), so there is no completed state. Logic is in `src/lib/assignments/`, mutations in `src/server-actions/assignment-actions.ts`.

**Assignments are private to their account.** Every query on them carries the acting user's `userId`, by-id writes included (`updateMany` / `deleteMany` with `{ id, userId }`), and the `courseId` in the input must be one of that user's Courses. Updating or completing another account's id answers exactly as a nonexistent one does (`{ ok: false, error: "That assignment no longer exists." }`); don't add a distinct "not yours" answer. The Course cards' open count and the drop impact count Assignments through the user's own Course, which is only safe because of the Course ownership check on every write, so any new write path needs it too (the database doesn't enforce that an Assignment and its Course share an owner). `src/lib/assignments/isolation.integration.test.ts` proves this with two accounts across the actions, pages and reminder tick; a new surface that shows Assignments belongs in it.

A `Course` carries its own weekly meeting schedule (`daysOfWeek` Monday to Friday, `startTime`/`endTime` as "HH:mm"); the Schedule page just reads Courses. A Course may be unscheduled (no days and empty times, like the migrated "Unassigned (migrated)" Course) and is then not drawn on the Schedule; when days are chosen the times are required and end must be after start. Validation is `src/lib/courses/validation.ts` and create/update are `src/lib/courses/store.ts` (the actions in `course-actions.ts` are thin wrappers; `revalidateCourseViews()` in `src/lib/courses/revalidate.ts` refreshes every page that shows Courses). Deleting a Course cascades to its Assignments, Grade Categories and Grade Entries (`src/lib/courses/drop.ts` computes the impact shown in the confirm dialog). Grades live on the course detail page: `GradeCategory` (named, weighted) and `GradeEntry` (points earned / possible, standalone, not tied to an Assignment). Current Grade is derived by the pure `src/lib/grades/currentGrade.ts` and never stored; actions are in `src/server-actions/grade-actions.ts`.

Assignment status (Overdue / Due today / Due soon within 7 days / Upcoming) is never stored. `src/lib/assignments/status.ts` derives it from `dueAt`, the current time and an IANA timezone (pure functions, tested). Don't compare dates with the server's own timezone. The timezone is `User.timezone` (Settings, default `America/Chicago`). Every time-related surface uses it, never the browser's or the server's own zone: the Dashboard, the Assignments table and the shared Assignment form, the Calendar, the Course card's "Next due" and the worker's Reminders. Server components read it with `getProfile()` and pass `timeZone` down as a prop. The shared helpers live in `src/lib/time/`: `localDate`, `localTimeOfDay` and the cached `zonedFormatter` / `formatDueDay` / `formatDueTime`, plus `zonedTimeToInstant(day, time, timeZone)`, which the Assignment form uses to turn the entered due date and time into the stored instant (DST-aware: a time repeated by the autumn change takes its first occurrence, one skipped by the spring change moves forward). The only place that reads the browser timezone is Settings' "Use this device's timezone" button. Until the student saves Settings the timezone is the `America/Chicago` default (`DEFAULT_TIMEZONE`), and the Assignment form says which zone times are in and links to Settings while it is still that default. A Course's "Next due" is its earliest open Assignment, overdue included (`src/lib/courses/nextDue.ts`); the Dashboard's "Next:" under Due this week deliberately skips already-overdue work.

### Worker (`worker/index.ts`)

A separate long-running process (not part of the Next.js app). It runs exactly two interval ticks. The reminder tick asks the database "is one due?" (the guard is pure and uses persisted state, so a restart can never cause a second Reminder; there is no sleep-until-tomorrow loop):

- **login-failure prune** — hourly plus once at startup: `pruneLoginFailures` (see Auth).
- **reminders** — every 5 minutes plus once at startup: `runReminderTick` (`src/lib/reminders/tick.ts`, guard in `guard.ts`). For each user with `remindersEnabled` it independently evaluates two Reminders against the same pure guard: the Morning Reminder (`User.morningReminderTime`, default `08:00`) and the Last-chance Reminder (`User.lastChanceReminderTime`, default `23:30`), a final nudge late in the day. Once a Reminder's own local time is reached, that Reminder hasn't gone out for today's local date (`ReminderState.morningSentLocalDate` / `lastChanceSentLocalDate`) and at least one Assignment is due today, it sends one count-only push to each device via `sendPushToUser` and records the date for that Reminder — the Last-chance push body is prefixed "Last chance:" so it reads differently from the morning one. Both Reminders share the one `remindersEnabled` switch and no ordering between the two times is enforced, but each is otherwise independent: either can fire on its own schedule, and both can fire the same local day. It reads only the local database apart from the push. If no device accepts a given Reminder and one failed transiently, only that Reminder's `ReminderState.morningFailedAt` / `lastChanceFailedAt` is recorded and the guard retries it 15 minutes later until the local day ends. When nothing is recorded (no device registered, VAPID not configured) and when it is (any device attempted) is spelled out in `docs/deployment/worker.md`.

**Run exactly one instance**; two would each evaluate the guard in the same tick and could both push. Ticks are wrapped so a slow run never overlaps the next and a failure is logged and retried on the next interval. Run directly with `tsx` (resolves the `@/*` tsconfig path alias fine); it is not bundled by Next and needs the *full* `node_modules`, unlike the app's pruned standalone output. It needs `DATABASE_URL` and the three `VAPID_*` variables; `AUTH_URL` is only the VAPID subject fallback.

### PWA, service worker and push (`public/sw.js`, `src/lib/push/`)

- **Manifest and icons:** `src/app/manifest.ts` (served at `/manifest.webmanifest`; its colours mirror `--background` by hand, since a manifest can't read CSS variables), icons in `public/icons/` and `src/app/favicon.ico` generated by `scripts/generate-icons.mjs` (committed output). iOS standalone meta and the `viewport-fit=cover` / safe-area padding (`env(safe-area-inset-*)` in `globals.css` and the layouts) are in `src/app/layout.tsx`.
- **Service worker:** `public/sw.js` is a static classic script served as-is at `/sw.js` (not bundled), registered by `ServiceWorkerRegister` in production builds only. It is deliberately online-only: it precaches `/offline.html` and serves it for a navigation that fails outright or gets a 502/503/504 from the proxy (Tailscale off, app down), and caches nothing else. If `public/offline.html` changes, bump `OFFLINE_CACHE` in `sw.js`. It also handles `push` (always shows a notification, because iOS revokes permission for a worker that doesn't) and `notificationclick` (opens or focuses `/assignments`, same-origin paths only). Its pure helpers are exported through a guarded `module.exports` so `src/lib/pwa/service-worker.test.ts` can test them. `next.config.ts` serves `/sw.js` with no-cache headers and a strict CSP, and `/offline.html` with no-cache.
- **Push:** `src/lib/push/`. `vapid.ts` reads `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` from the runtime environment (never `NEXT_PUBLIC_*`; the Settings page hands the public key to the client as a prop; the subject falls back to an https `AUTH_URL`). `sendPushToUser` (`send.ts`) pushes to every enabled device, deletes subscriptions the push service reports gone (404/410), and never throws for delivery problems. `payload.ts` builds the deliberately generic, count-only text so no assignment titles pass through Apple's relay. Each device is one `PushSubscription` row, created by the "Enable reminders on this device" button; `User.remindersEnabled` is the separate overall switch. The VAPID pair must be generated once and kept stable, or every registered device silently stops receiving pushes. Server actions: `src/server-actions/push-actions.ts`. Setup and the manual checks are in `docs/deployment/push-notifications.md`.

### Docker (`Dockerfile`, `docker-compose.yml`)

The Dockerfile lives at the repository root (not `docker/`) because the shared CI pipeline (see CI below) builds and Trivy-scans it with a plain `docker build .`. Base image is `node:24-alpine` in every stage. Two build targets, three logical uses:
- `runner` — the `app` service. Next's `output: "standalone"` traces and bundles first-party `src/` code (including the generated Prisma client) directly into `.next/server` chunks, so **no manual copying of `src/generated/prisma` into the image is needed** — verified by running the standalone server directly. `public/` (including `sw.js`, `offline.html` and the icons) is copied next to `server.js`, all `--chown=node:node`. It runs as the base image's built-in non-root `node` user (`USER node`) and sets `ENV HOSTNAME=0.0.0.0`, overriding Docker's auto-set `HOSTNAME` (the container id), which Next's standalone `server.js` would otherwise bind to literally instead of all interfaces — breaking any same-container `127.0.0.1` health check. A `HEALTHCHECK` hits `/api/health` with Node's built-in `fetch` (no extra OS packages); `docker-compose.yml` adds the same check for the `app` service.
- `builder` — has full `node_modules` + source, reused as-is for both the one-shot `migrate` service (`npx prisma migrate deploy`) and the long-running `worker` service (`npx tsx worker/index.ts`), just with different `command:` overrides in compose. There's no separate `Dockerfile.worker`.

Postgres is **not** a compose service: all three services join the external `database-network` and use `DATABASE_URL` from `.env`, pointing at a Postgres container that runs separately. Compose passes `DATABASE_URL`, `AUTH_SECRET`/`AUTH_URL` and the VAPID variables to `app`, and a subset to `worker` (see Worker). A new env var read by the code must be added to the relevant service in `docker-compose.yml` as well as to `.env.example`.

### CI (`.github/workflows/ci.yml`)

Calls a shared reusable workflow (`bennettsteg/ci-templates`) that runs this repo's `test-command` (install, `prisma generate`, lint, typecheck, `test:unit`, build — failing fast on the first failure), then builds the root `Dockerfile` and Trivy-scans it (fails on HIGH/CRITICAL), pushing to `ghcr.io` on `main`. `npm run test:unit` excludes the live-database tests (suffixed `*.integration.test.ts`; see Commands above) since CI has no database — `npm test` still runs everything locally. `/api/health` returns a bare `ok` as plain text (not JSON) so both the Dockerfile's `HEALTHCHECK` and compose's can check it without parsing anything.

### Server Actions vs. Route Handlers

Route Handlers (`src/app/api/**/route.ts`) exist only where something must be a real HTTP endpoint: NextAuth's callback and the health check (`/api/health`). Everything else that mutates data goes through `src/server-actions/*.ts` (`"use server"` files called directly from client components; assignments, courses, grades, links, profile, push, login) — follow this split for new mutations rather than adding more route handlers. The pattern (all but the login action) is: the action first calls `requireUserId()` from `src/lib/session.ts`, delegates to a function in `src/lib/<area>/` that takes `userId` (where the logic and the tests live), then `revalidatePath`s the affected pages.

### Theme

`globals.css` defines a single dark palette (no light/dark toggle) via the shadcn CSS-variable system, sampled from the StudyDesk mockups in `design/`: warm charcoal surfaces (`--background` `#292727`, `--card`/`--sidebar` `#2e2b2b`, `--border` `#3e3a3a`), deep oxblood primary (`--primary` `#810505`, used for active nav, primary buttons, today), off-white text (`#eeebeb`, muted `#a8a1a1`), plus StudyDesk extras exposed as Tailwind colors: `highlight` (`#c68f8f` — grade bars, text links), `due-soon`/`due-soon-foreground` (cream badge), `success`, `surface-sunken`. Typography is DM Sans via `next/font/google` (`--font-dm-sans` → Tailwind `font-sans`/`font-heading`); `h1`–`h3` default to bold. UI primitives in `src/components/ui/` (shadcn, built on `@base-ui/react`, not Radix) already consume these variables, so most restyling should happen in `globals.css`, not by hardcoding colors in components. Avoid reintroducing Tailwind's default palette classes (`zinc-*`, `blue-*`, etc.) in app code — use the theme tokens (`bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`, ...) instead. The Calendar is a hand-built month grid (`src/components/calendar/CalendarMonth.tsx`, geometry in `src/lib/calendar/month.ts`); there is no calendar library.

The app shell has no top header: desktop gets `Sidebar`, phones get `MobileNav` (three tabs + "More"), both driven by the seven-section list in `src/components/layout/nav.ts` (Dashboard, Assignments, Courses, Schedule, Calendar, Links, Settings). Sign-out lives in Settings.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues (`bennettsteg/Student-Dashboard-App`), accessed via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
