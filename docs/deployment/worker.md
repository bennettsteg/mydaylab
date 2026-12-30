# The background worker

The `worker` service in `docker-compose.yml` runs `worker/index.ts`, a separate long-running process. It does exactly two jobs: the daily **Reminders** (a Morning Reminder and a Last-chance Reminder), and an hourly (and at startup) deletion of failed-login counts too old to matter ([accounts.md](accounts.md)), logged as `[worker] login-failure prune tick: ...`. Nothing else runs there.

## Run one instance

Run one worker: there is nothing to gain from more (do not use `docker compose up --scale worker=2`). A second copy on the same database is harmless to Reminders, though: before sending, a worker claims that Reminder for today's local date with a single conditional database update, and only the worker whose update succeeds sends. A restart is safe too: whether a Reminder is due is read from the database, never kept in memory, so restarting the worker cannot cause a second Reminder.

## How the daily Reminders work

- A tick every 5 minutes (and one at startup) looks at each user who has Reminders switched on. It reads only the database: no external call apart from the push itself.
- There are two Reminders, evaluated independently against the same rule: a **Morning Reminder** (default 08:00) and a **Last-chance Reminder** (default 23:30), a final nudge late in the day. Each is due when the overall Reminders switch is on, the local time in your timezone has reached *that Reminder's own* time, *that* Reminder hasn't been sent for today's local date, and at least one Assignment is due today (same local calendar date, including one whose time has already passed today). There is no ordering enforced between the two times, and either can fire on its own schedule — both can fire the same day.
- Each sends one push per enabled device, with only a count and no titles — the Morning Reminder says "2 assignments due today", the Last-chance Reminder says "Last chance: 2 assignments due today". Tapping it opens Assignments. See [push-notifications.md](push-notifications.md) for devices and VAPID keys.
- Afterwards the local date is stored (per user, per Reminder, in the database), so later ticks and a worker restart never send a second instance of either Reminder that day. "At or after the reminder time" means a worker that was down at 08:00 and starts at 08:40 still sends the Morning Reminder that morning, and a reminder time that a daylight-saving jump skips fires right after the jump.
- What is recorded when delivery is unusual, per Reminder:
  - **At least one device accepted it** (or every device was reported gone): the day is recorded for that Reminder, so devices that already got it are never sent it again. A device that failed transiently while another accepted keeps its registration and gets tomorrow's digest; one the push service reports gone (404/410) is deleted.
  - **No device accepted it and at least one failed for a transient reason** (push-service outage, network): the failure time is recorded for that Reminder and the day is not. That Reminder is retried once at least 15 minutes have passed, on the next 5-minute tick, until it succeeds or the local day ends at midnight. Nothing was accepted, so a retry cannot duplicate. If every attempt that day fails, that Reminder never arrives and the worker logs each failure.
  - **No device is registered:** nothing is recorded. Nothing was sent, so there is no risk of a duplicate, and a device you enable later the same day still receives that Reminder on the next tick.
  - **The server can't send pushes at all** (VAPID keys missing or invalid): nothing is recorded and the worker logs the error on each tick; fix the keys and the Reminder goes out the same day.
- The date is claimed before the push is sent and put back when nothing is to be recorded (no device registered, VAPID not configured, a transient failure), so the rows above describe the state after the tick, not during it. If the worker process crashes while a send is in flight, that one Reminder is not sent again that day: the claim stays and nothing retries it. The window is the few seconds a send takes, and it is accepted over a duplicate.
- The ticks are logged as `[worker] reminder tick: ...`; check them with `docker compose logs worker`.

## Environment

The worker needs `DATABASE_URL` (in compose, built for the least-privilege `app_runtime` user: [database-roles.md](database-roles.md)), plus `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` to send Reminders (`AUTH_URL` is only the VAPID subject fallback). `docker-compose.yml` passes all of them. The worker is on the `internal` network (the database) and on `egress`, its only way out, which it needs to reach the push services; nothing else is on `egress`. The timezone, the two reminder times and the on/off switch are Settings, stored in the database, not environment variables.

The `ReminderState` table (the stored last-sent dates, one per Reminder) comes from `prisma migrate deploy`, which the `migrate` service runs before the worker starts.
