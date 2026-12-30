# MyDayLab is one app with two Sub-apps, Student and Fitness

MyDayLab was a single-purpose Student dashboard. It now has two areas behind the same login, **Student** and **Fitness**, called **Sub-apps** (`CONTEXT.md`). We keep them in one deployment, one installed app and one codebase, rather than running two apps or two PWAs, because the login, the Account, Settings, the database, the worker and the install identity are already shared, and a second deployment would duplicate all of them for one operator with a few accounts.

**Structure.** After every login the Account lands on the **Hub** at `/`, a page of one tile per Sub-app. The Hub is not remembered: the installed app's start URL is `/`, so the home-screen icon always opens it. Student lives under `/student` and Fitness under `/fitness`. Each Sub-app has its own navigation (the shared shell components take a configuration of brand, sections and a Hub link) and its own theme, and links back to the Hub from its sidebar and its phone "More" menu. Settings is one shared piece of UI mounted three times, at the Hub level, under Student and under Fitness, so each context keeps its own shell; its Reminder settings stay labelled Student because they only concern Assignments. Sign-out stays in Settings.

**The URL move.** Student used to be at the root (`/assignments`, `/courses/:id`, and so on). The old pages redirect to their `/student` equivalents with **non-permanent** redirects configured in `next.config.ts`, so installed apps, bookmarks and Reminders sent before the move keep working and a later change of mind isn't pinned in a browser's cache. `/` and `/settings` are not redirected: they keep their paths and now mean the Hub and the Hub-level Settings. The push notification's target, every `revalidatePath` that names a Student page and Student's own links use the new prefix. The proxy's public-path list is unchanged: the Hub, `/student` and `/fitness` all require a session, and every page, layout and server action still calls `requireUserId()` first.

**Shared versus separate.** Each Sub-app owns a folder in each of four trees: `components/<subapp>`, `lib/<subapp>`, `server-actions/<subapp>` and the route tree under `app/`. Everything else is shared: UI primitives, PWA and push code, accounts, auth, the session guard, the database client, id validation, time helpers, profile and Settings, and the shell building blocks. The rule, checked on every file by `src/lib/folderBoundary.test.ts`:

- Student code never imports Fitness code, and Fitness code never imports Student code.
- Shared code never imports either Sub-app.
- Sub-app code may import shared code.

If two Sub-apps need the same logic, it is either promoted to shared code on purpose or duplicated, never imported across. The Hub names a Sub-app only by its URL prefix. The worker stays Student-only and single-instance.

**Consequences.**

- Adding a Sub-app is a new folder in each tree, a nav config, a Hub tile and a Settings mount, with no change to the others.
- A new Settings mount must also be added to the paths the push actions revalidate.
- The two Sub-apps' data stays separate by ownership and isolation tests, not by deployment; a mistake in shared code (session, database role) affects both.
- The old root URLs are kept indefinitely for now. Dropping the redirects later is safe only once no installed app or notification can still point at them.
