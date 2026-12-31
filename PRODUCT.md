# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Mostly one person: the operator, who is a student and also lifts. They use it daily on their own devices, installed as a PWA on a phone (quick check-ins between classes, logging sets in the gym) and on a laptop. The operator can create a few more accounts, each private to its owner, but there is no sign-up and no multi-tenant audience.

## Product Purpose
MyDayLab is one self-hosted app with two Sub-apps behind a login, chosen from the Hub after every login.
- **Student:** a dashboard for hand-entered Courses, Assignments, grades (weighted Current Grade) and Links, with a Schedule, a month Calendar, and Web Push Reminders for Assignments due today.
- **Fitness:** a strength-training tracker with Exercises, Workouts, Workout Logs (Sets exist only once ticked), a month calendar of Logs, and a per-Exercise Progression chart.

Success is that the operator opens it daily because it is faster and calmer than the general tools it replaces.

## Positioning
Private, self-hosted and deliberately small. Data lives on the operator's own VM behind a public HTTPS address through their Cloudflare tunnel; the app reads nothing from outside services (no Blackboard or mail sync, no analytics), everything is entered by hand, and there is no sign-up. A general tool (Notion, a calendar, a commercial fitness app) cannot truthfully claim both ownership of the data and a scope cut to exactly what this one person uses.

## Operating Context
Docker stack on a VM (app, worker, Postgres), installed on the operator's devices as a PWA that opens on the Hub. Online-only service worker with an offline page. Times use the Account's timezone (default America/Chicago), never the browser's or server's. Domain language is in `CONTEXT.md`; decisions in `docs/adr/`; operations in `docs/deployment/`.

## Capabilities and Constraints
- Hub at `/` with a tile per Sub-app; Student under `/student`, Fitness under `/fitness`. The Sub-apps share only the login, the Account and Settings; code may not cross between them (enforced by a test).
- Terminology matters: use the `CONTEXT.md` terms (Account, Sub-app, Hub, Assignment, Complete, Reminder, Workout Log, Set, Progression) and avoid the listed alternatives in UI copy.
- Completing an Assignment permanently deletes it after confirmation; there is no completed state.
- Fitness weights are stored and shown in each Exercise's own unit (kg or lb), never converted. Cardio and timed movements are out of scope.
- Fitness sends no Reminders; the worker is Student-only.
- Existing UI: shadcn on `@base-ui/react`, Tailwind, DM Sans, a dark-only theme driven by CSS variables (Student: charcoal and oxblood; Fitness: a `.fitness-theme` token override, slate and teal).

## Brand Commitments
The name MyDayLab and its atom icon, with Student and Fitness Sub-app tile icons in `public/icons/`. Fitness keeps its own slate-and-teal identity distinct from Student. No other binding brand constraints were stated.

## Evidence on Hand
The original Student mockups are no longer in the repo; the shipped code is the reference. No testimonials, metrics or user research exist; do not fabricate any.

## Product Principles
1. **Private and self-owned first.** Nothing leaves the operator's server except the Reminder push; never add features that need outside services or tracking.
2. **Small on purpose.** Every screen serves a daily job for one person; resist general-purpose bloat.
3. **Fast to enter, quick to read.** Manual entry is the cost of the product, so logging and glancing (due soon, last workout, current grade, progression) must take seconds, on a phone, often one-handed.
4. **Two Sub-apps, one household.** They feel like siblings (shared shell and primitives) but each keeps its own identity and data.
5. **Honest state.** Derived values (status, Current Grade, Progression) are shown as computed, with clear empty and zero states rather than invented numbers.

## Accessibility & Inclusion
No specific needs beyond good practice: aim for WCAG AA contrast, keyboard operability, labelled controls and reduced-motion respect. The Fitness theme already uses near-black text on teal because white fails contrast there.
