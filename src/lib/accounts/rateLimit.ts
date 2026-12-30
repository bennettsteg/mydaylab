import { createHash } from "node:crypto";

import { prisma } from "@/lib/db";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

const IP_WINDOW = 15 * MINUTE;
const IP_FREE_FAILURES = 5;
const IP_FIRST_BACKOFF = 1 * SECOND;
const IP_MAX_BACKOFF = 5 * MINUTE;

const USERNAME_WINDOW = 60 * MINUTE;
const USERNAME_FAILURE_LIMIT = 20;
const USERNAME_DENY = 15 * MINUTE;
const USERNAME_LOOKBACK = USERNAME_WINDOW + USERNAME_DENY;

const ADMISSION_LOCK_KEY = 7_105_201;
const ADMISSION_QUEUE_LIMIT = 10 * SECOND;

const MAX_IP_LENGTH = 64;
const IP_WHEN_HEADER_MISSING = "unknown";

/**
 * The address Cloudflare says the request came from (CF-Connecting-IP), never the connecting
 * socket, which behind a tunnel is the same for everyone. The header is only as trustworthy as
 * the path in: whoever can reach the app without going through Cloudflare can write what they
 * like in it.
 */
export function clientIp(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip")?.trim().slice(0, MAX_IP_LENGTH) || IP_WHEN_HEADER_MISSING
  );
}

export interface LoginLimiter {
  admitAndRecordFailure: (ip: string, username: string) => Promise<boolean>;
  forgiveFailures: (ip: string, username: string) => Promise<void>;
}

interface IpFailure {
  at: number;
  runPosition: number;
}

function ipBlockedUntil(latest: IpFailure | undefined): number {
  if (!latest || latest.runPosition < IP_FREE_FAILURES) return 0;
  const wait = IP_FIRST_BACKOFF * 2 ** (latest.runPosition - IP_FREE_FAILURES);
  return latest.at + Math.min(wait, IP_MAX_BACKOFF);
}

const failuresInWindow = (times: number[], windowEnd: number, window: number) =>
  times.filter((at) => at > windowEnd - window).length;

function continuesBackoffRun(latest: IpFailure | undefined, time: number): latest is IpFailure {
  return (
    latest !== undefined &&
    latest.runPosition >= IP_FREE_FAILURES &&
    latest.at > time - IP_WINDOW
  );
}

function nextRunPosition(recent: IpFailure[], latest: IpFailure | undefined, time: number): number {
  if (continuesBackoffRun(latest, time)) return latest.runPosition + 1;
  return failuresInWindow(recent.map((failure) => failure.at), time, IP_WINDOW) + 1;
}

function usernameBlockedUntil(failures: number[]): number {
  if (failures.length === 0) return 0;
  const latest = Math.max(...failures);
  return failuresInWindow(failures, latest, USERNAME_WINDOW) < USERNAME_FAILURE_LIMIT
    ? 0
    : latest + USERNAME_DENY;
}

const hashOf = (username: string) => createHash("sha256").update(username).digest("hex");

export async function pruneLoginFailures(now: Date = new Date()): Promise<number> {
  const horizon = new Date(now.getTime() - USERNAME_LOOKBACK);
  const { count } = await prisma.loginFailure.deleteMany({
    where: { failedAt: { lte: horizon } },
  });
  return count;
}

type LoginFailureStore = Pick<typeof prisma, "loginFailure">;

export function createLoginLimiter(
  now: () => Date = () => new Date(),
  client: Pick<typeof prisma, "$transaction" | "loginFailure"> = prisma,
): LoginLimiter {
  async function failures(
    db: LoginFailureStore,
    where: { ip: string } | { usernameHash: string },
    reach: number,
    time: number,
  ) {
    const rows = await db.loginFailure.findMany({
      where: { ...where, failedAt: { gt: new Date(time - reach) } },
      select: { failedAt: true, runPosition: true },
      orderBy: [{ failedAt: "desc" }, { runPosition: "desc" }],
    });
    return rows.map((row) => ({ at: row.failedAt.getTime(), runPosition: row.runPosition }));
  }

  async function admitAndRecordFailure(db: LoginFailureStore, ip: string, username: string) {
    const time = now().getTime();
    const usernameHash = hashOf(username);
    const byIp = await failures(db, { ip }, IP_WINDOW, time);
    const byUsername = await failures(db, { usernameHash }, USERNAME_LOOKBACK, time);
    const latest = byIp.at(0);
    const usernameFailures = byUsername.map((failure) => failure.at);
    if (time < ipBlockedUntil(latest) || time < usernameBlockedUntil(usernameFailures)) {
      return false;
    }

    await db.loginFailure.create({
      data: {
        ip,
        usernameHash,
        failedAt: new Date(time),
        runPosition: nextRunPosition(byIp, latest, time),
      },
    });
    return true;
  }

  return {
    admitAndRecordFailure: (ip, username) =>
      client.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADMISSION_LOCK_KEY})`;
          return admitAndRecordFailure(tx, ip, username);
        },
        { maxWait: ADMISSION_QUEUE_LIMIT, timeout: ADMISSION_QUEUE_LIMIT },
      ),
    async forgiveFailures(ip, username) {
      await client.loginFailure.deleteMany({ where: { ip, usernameHash: hashOf(username) } });
    },
  };
}

export const loginLimiter = createLoginLimiter();
