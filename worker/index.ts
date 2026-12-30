import { pruneLoginFailures } from "@/lib/accounts/rateLimit";
import { runReminderTick } from "@/lib/student/reminders/tick";

const REMINDER_TICK_MS = 5 * 60 * 1000;
const PRUNE_TICK_MS = 60 * 60 * 1000;

function nonOverlappingLoggedTick(name: string, run: () => Promise<string>) {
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

const reminderTick = nonOverlappingLoggedTick("reminder", async () => {
  const r = await runReminderTick();
  return (
    `${r.usersChecked} user(s) checked, ${r.remindersDue} due, ` +
    `${r.remindersDelivered} delivered, ${r.failures} error(s)`
  );
});

const pruneTick = nonOverlappingLoggedTick("login-failure prune", async () => {
  return `${await pruneLoginFailures()} old row(s) deleted`;
});

console.log(
  `[worker] started; reminders tick every ${REMINDER_TICK_MS / 60_000} minutes, ` +
    `login-failure pruning every ${PRUNE_TICK_MS / 60_000} minutes.`,
);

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
