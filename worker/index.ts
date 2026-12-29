// Long-running background worker. It does exactly two things: the daily Reminders and pruning
// old failed-login counters. Blackboard sync was removed (ADR-0001).
//
// Run exactly ONE instance. All guard state is persisted, so a restart never causes a second
// Reminder, but two instances ticking at once would each evaluate the guard and could both push.
//
// Reminders are a tick that asks the database "is one due?" (src/lib/student/reminders/guard.ts); there
// is no sleep-until-tomorrow loop to drift or double-fire.
//  - reminders: every few minutes, reads only the local database (and sends the push).
//  - login failures: hourly, deletes rows too old for any attempt limit to depend on.

import { pruneLoginFailures } from "@/lib/accounts/rateLimit";
import { runReminderTick } from "@/lib/student/reminders/tick";

const REMINDER_TICK_MS = 5 * 60 * 1000;
const PRUNE_TICK_MS = 60 * 60 * 1000;

/**
 * Wraps a tick so a slow run never overlaps the next one, and a failing tick (e.g. database
 * unreachable) is logged and simply retried on the next interval.
 */
function guardedTick(name: string, run: () => Promise<string>) {
  let ticking = false;
  return async () => {
    if (ticking) return;
    ticking = true;
    try {
      console.log(`[worker] ${name} tick: ${await run()}`);
    } catch (e) {
      console.error(`[worker] ${name} tick failed:`, e instanceof Error ? e.message : e);
    } finally {
      ticking = false;
    }
  };
}

const reminderTick = guardedTick("reminder", async () => {
  const r = await runReminderTick();
  return `${r.checked} user(s) checked, ${r.due} due, ${r.delivered} delivered, ${r.errors} error(s)`;
});

const pruneTick = guardedTick("login-failure prune", async () => {
  return `${await pruneLoginFailures()} old row(s) deleted`;
});

console.log(
  `[worker] started; reminders tick every ${REMINDER_TICK_MS / 60_000} minutes, ` +
    `login-failure pruning every ${PRUNE_TICK_MS / 60_000} minutes.`,
);

// Tick once at startup: harmless after a restart because the guard reads persisted state.
void reminderTick();
void pruneTick();
const intervals = [
  setInterval(() => void reminderTick(), REMINDER_TICK_MS),
  setInterval(() => void pruneTick(), PRUNE_TICK_MS),
];

function shutdown(signal: string) {
  console.log(`[worker] received ${signal}, shutting down.`);
  for (const interval of intervals) clearInterval(interval);
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
