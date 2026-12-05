import { createHash } from "node:crypto";

import { prisma } from "@/lib/db";

import { processSemaphore } from "./semaphore";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

const IP_WINDOW = 15 * MINUTE;
const IP_FREE_FAILURES = 5;
const IP_FIRST_BACKOFF = 1 * SECOND;
const IP_MAX_BACKOFF = 5 * MINUTE;

const USERNAME_WINDOW = 60 * MINUTE;
const USERNAME_FAILURE_LIMIT = 20;
const USERNAME_DENY = 15 * MINUTE;

/**
 * Whom to count a request's login attempt against: the address Cloudflare says it came from
 * (CF-Connecting-IP), never the connecting socket, which behind a tunnel is the same for
 * everyone. Requests without the header are all counted together as "unknown", so leaving it out
 * buys no extra attempts. The header is only as trustworthy as the path in: whoever can reach
 * the app without going through Cloudflare can write what they like in it.
 */
export function clientIp(headers: Headers): string {
  // Cut to a bounded length; no real address is longer than 45 characters.
  return headers.get("cf-connecting-ip")?.trim().slice(0, 64) || "unknown";
}

/** Counts login attempts against their IP and username, and refuses the excess. */
export interface LoginLimiter {
  /** Whether this attempt may be evaluated. Admitting it counts it as a failure. */
  admit: (ip: string, username: string) => Promise<boolean>;
  /** Reports that an admitted attempt turned out to be a successful login. */
  succeeded: (ip: string, username: string) => Promise<void>;
}

/** An IP's failed attempt: when it was, and which one of its run it was. */
interface IpFailure {
  at: number;
  count: number;
}

/**
 * When an IP whose latest failure this is may next try, or 0 if it needn't wait. From the fifth
 * failure the wait is 1s, doubling with each further one.
 */
function ipBlockedUntil(latest: IpFailure | undefined): number {
  if (!latest || latest.count < IP_FREE_FAILURES) return 0;
  const wait = IP_FIRST_BACKOFF * 2 ** (latest.count - IP_FREE_FAILURES);
  return latest.at + Math.min(wait, IP_MAX_BACKOFF);
}

/**
 * Which failure of its run an attempt at `time` would be. The first five must fall within 15
 * minutes of each other. Once there are five, the run goes on until 15 minutes pass without a
 * failure: counting only the last 15 minutes would drop the wait back to nothing under steady
 * guessing, because the waits themselves push the earlier failures out of that window.
 */
function nextIpCount(recent: IpFailure[], latest: IpFailure | undefined, time: number): number {
  if (latest && latest.count >= IP_FREE_FAILURES && latest.at > time - IP_WINDOW) {
    return latest.count + 1;
  }
  return recent.filter((failure) => failure.at > time - IP_WINDOW).length + 1;
}

/**
 * Until when a username with these failure times is denied, or 0 if it isn't: 15 minutes from a
 * failure that was at least the 20th within the hour before it.
 */
function usernameBlockedUntil(failures: number[]): number {
  if (failures.length === 0) return 0;
  const latest = Math.max(...failures);
  const count = failures.filter((at) => at > latest - USERNAME_WINDOW).length;
  return count < USERNAME_FAILURE_LIMIT ? 0 : latest + USERNAME_DENY;
}

const hashOf = (username: string) => createHash("sha256").update(username).digest("hex");

// Admissions go one at a time, so each sees every attempt admitted before it: otherwise a
// simultaneous burst would all read the counters before any of them had written to them. This
// relies on the app being a single process, which it is.
const oneAtATime = processSemaphore("login-admission", 1);

/**
 * Deletes the failures too old for either limit to depend on (the username's reaches furthest
 * back: a deny window rests on the hour before the failure that opened it). Returns how many.
 */
export async function pruneLoginFailures(now: Date = new Date()): Promise<number> {
  const horizon = new Date(now.getTime() - (USERNAME_WINDOW + USERNAME_DENY));
  const { count } = await prisma.loginFailure.deleteMany({
    where: { failedAt: { lte: horizon } },
  });
  return count;
}

export function createLoginLimiter(
  now: () => Date = () => new Date(),
  db: Pick<typeof prisma, "loginFailure"> = prisma,
): LoginLimiter {
  /** The failures matching `where` that could still matter, latest first. */
  async function failures(
    where: { ip: string } | { usernameHash: string },
    reach: number,
    time: number,
  ) {
    const rows = await db.loginFailure.findMany({
      where: { ...where, failedAt: { gt: new Date(time - reach) } },
      select: { failedAt: true, ipCount: true },
      orderBy: [{ failedAt: "desc" }, { ipCount: "desc" }],
    });
    return rows.map((row) => ({ at: row.failedAt.getTime(), count: row.ipCount }));
  }

  async function admit(ip: string, username: string) {
    const time = now().getTime();
    const usernameHash = hashOf(username);
    const byIp = await failures({ ip }, IP_WINDOW, time);
    const byUsername = await failures({ usernameHash }, USERNAME_WINDOW + USERNAME_DENY, time);
    const latest = byIp.at(0);
    const usernameFailures = byUsername.map((failure) => failure.at);
    // A refused attempt records nothing, so it counts toward neither limit.
    if (time < ipBlockedUntil(latest) || time < usernameBlockedUntil(usernameFailures)) {
      return false;
    }

    const ipCount = nextIpCount(byIp, latest, time);
    await db.loginFailure.create({
      data: { ip, usernameHash, failedAt: new Date(time), ipCount },
    });
    return true;
  }

  return {
    admit: (ip, username) => oneAtATime(() => admit(ip, username)),
    async succeeded(ip, username) {
      // Takes back this attempt's count, and forgives the same person's earlier typos. Only
      // this username's: failures against others from the same IP stay counted.
      await db.loginFailure.deleteMany({ where: { ip, usernameHash: hashOf(username) } });
    },
  };
}

export const loginLimiter = createLoginLimiter();
