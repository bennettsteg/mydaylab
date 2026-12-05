import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, describe, expect, it } from "vitest";

import { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

import { createLoginLimiter, pruneLoginFailures } from "./rateLimit";

// Live-database tests of the attempt limiter, on a clock the test moves by hand. Every test uses
// its own IPs and usernames, so counters never carry over from one to another.

const RUN = `rl-${process.pid}-${Date.now()}`;
let sequence = 0;
const newIp = () => `${RUN}-ip-${++sequence}`;
const newUsername = () => `${RUN}-user-${++sequence}`;

const SECOND = 1000;
const MINUTE = 60 * SECOND;

function startClock() {
  let time = Date.parse("2026-03-01T12:00:00Z");
  const limiter = createLoginLimiter(() => new Date(time));
  return { limiter, now: () => new Date(time), advance: (ms: number) => void (time += ms) };
}

type Clock = ReturnType<typeof startClock>;

/** `count` admitted attempts from one IP, each against a different username. */
async function failFromIp({ limiter }: Clock, ip: string, count: number) {
  for (let i = 0; i < count; i++) {
    expect(await limiter.admit(ip, newUsername())).toBe(true);
  }
}

/** Asserts the IP may try again after exactly `delay`, and uses that attempt up as a failure. */
async function expectBackoff(clock: Clock, ip: string, delay: number) {
  clock.advance(delay - 1);
  expect(await clock.limiter.admit(ip, newUsername())).toBe(false);
  clock.advance(1);
  expect(await clock.limiter.admit(ip, newUsername())).toBe(true);
}

afterAll(async () => {
  await prisma.loginFailure.deleteMany({ where: { ip: { startsWith: RUN } } });
  await prisma.$disconnect();
});

describe("per-IP backoff", () => {
  it("starts after the fifth failure and doubles each time, up to 5 minutes", async () => {
    const clock = startClock();
    const ip = newIp();
    await failFromIp(clock, ip, 5);

    for (const seconds of [1, 2, 4, 8, 16, 32, 64, 128, 256, 300]) {
      await expectBackoff(clock, ip, seconds * SECOND);
    }
  });

  it("stays at 5 minutes for as long as the failures keep coming", async () => {
    const clock = startClock();
    const ip = newIp();
    await failFromIp(clock, ip, 5);
    for (const seconds of [1, 2, 4, 8, 16, 32, 64, 128, 256]) {
      await expectBackoff(clock, ip, seconds * SECOND);
    }

    // Well over the 15 minutes and the hour after which the first failures stop counting.
    for (let i = 0; i < 30; i++) {
      await pruneLoginFailures(clock.now());
      await expectBackoff(clock, ip, 5 * MINUTE);
    }
  });

  it("ends after 15 minutes without a failure", async () => {
    const clock = startClock();
    const ip = newIp();
    await failFromIp(clock, ip, 5);
    await expectBackoff(clock, ip, 1 * SECOND);
    clock.advance(15 * MINUTE);

    await failFromIp(clock, ip, 5);
    await expectBackoff(clock, ip, 1 * SECOND);
  });

  it("leaves other IPs alone", async () => {
    const clock = startClock();
    await failFromIp(clock, newIp(), 5);

    await failFromIp(clock, newIp(), 5);
  });

  it("only counts failures within 15 minutes of each other", async () => {
    const clock = startClock();
    const ip = newIp();
    await failFromIp(clock, ip, 4);
    clock.advance(15 * MINUTE);

    // The four are too old to join these: five more attempts before any wait.
    await failFromIp(clock, ip, 5);
    await expectBackoff(clock, ip, 1 * SECOND);
  });
});

/** `count` admitted attempts at one username, each from a different IP. */
async function failForUsername({ limiter }: Clock, username: string, count: number) {
  for (let i = 0; i < count; i++) {
    expect(await limiter.admit(newIp(), username)).toBe(true);
  }
}

describe("per-username deny window", () => {
  it("opens for 15 minutes after the 20th failure, whichever IPs they came from", async () => {
    const clock = startClock();
    const username = newUsername();
    await failForUsername(clock, username, 20);

    expect(await clock.limiter.admit(newIp(), username)).toBe(false);
    clock.advance(15 * MINUTE - 1);
    expect(await clock.limiter.admit(newIp(), username)).toBe(false);
    clock.advance(1);
    expect(await clock.limiter.admit(newIp(), username)).toBe(true);
  });

  it("reopens on a further failure within the hour", async () => {
    const clock = startClock();
    const username = newUsername();
    await failForUsername(clock, username, 20);
    clock.advance(15 * MINUTE);
    await failForUsername(clock, username, 1);

    expect(await clock.limiter.admit(newIp(), username)).toBe(false);
  });

  it("is for that username only", async () => {
    const clock = startClock();
    await failForUsername(clock, newUsername(), 20);

    await failForUsername(clock, newUsername(), 1);
  });

  it("counts failures over a rolling hour", async () => {
    const clock = startClock();
    const username = newUsername();
    await failForUsername(clock, username, 1);
    clock.advance(30 * MINUTE);
    await failForUsername(clock, username, 18);
    clock.advance(30 * MINUTE);

    // The first is now an hour old, so this is the 19th failure within the hour, not the 20th.
    await failForUsername(clock, username, 1);
    await failForUsername(clock, username, 1);
    expect(await clock.limiter.admit(newIp(), username)).toBe(false);
  });
});

describe("an attempt the limiter refuses", () => {
  it("doesn't lengthen the IP's backoff", async () => {
    const clock = startClock();
    const ip = newIp();
    await failFromIp(clock, ip, 5);

    for (let i = 0; i < 30; i++) {
      expect(await clock.limiter.admit(ip, newUsername())).toBe(false);
    }

    await expectBackoff(clock, ip, 1 * SECOND);
    await expectBackoff(clock, ip, 2 * SECOND);
  });

  it("doesn't count toward the username when the IP's backoff refused it", async () => {
    const clock = startClock();
    const ip = newIp();
    const username = newUsername();
    await failFromIp(clock, ip, 5);

    for (let i = 0; i < 30; i++) await clock.limiter.admit(ip, username);

    await failForUsername(clock, username, 20);
  });

  it("doesn't count toward the IP, or extend the window, when the username refused it", async () => {
    const clock = startClock();
    const ip = newIp();
    const username = newUsername();
    await failForUsername(clock, username, 20);

    clock.advance(10 * MINUTE);
    for (let i = 0; i < 30; i++) {
      expect(await clock.limiter.admit(ip, username)).toBe(false);
    }

    await failFromIp(clock, ip, 5);
    clock.advance(5 * MINUTE);
    await failForUsername(clock, username, 1);
  });
});

describe("a simultaneous burst", () => {
  const admitted = (answers: boolean[]) => answers.filter(Boolean).length;

  it("gets no more than 5 attempts out of one IP", async () => {
    const { limiter } = startClock();
    const ip = newIp();

    const answers = await Promise.all(
      Array.from({ length: 40 }, () => limiter.admit(ip, newUsername())),
    );

    expect(admitted(answers)).toBe(5);
  });

  it("gets no more than 20 attempts at one username, even across limiter instances", async () => {
    // The login form and the Auth.js route can each hold their own copy of the module.
    const first = startClock().limiter;
    const second = startClock().limiter;
    const username = newUsername();

    const answers = await Promise.all(
      Array.from({ length: 60 }, (_, i) => (i % 2 ? first : second).admit(newIp(), username)),
    );

    expect(admitted(answers)).toBe(20);
  });
});

describe("pruning", () => {
  const countFor = (ip: string) => prisma.loginFailure.count({ where: { ip } });

  it("deletes failures once no limit can still depend on them, and no sooner", async () => {
    const clock = startClock();
    const ip = newIp();
    const username = newUsername();
    // 19 failures, then the 20th 59 minutes on: it opens a deny window that still rests on the
    // first 19 when they are 74 minutes old.
    for (let i = 0; i < 19; i++) await clock.limiter.admit(newIp(), username);
    clock.advance(59 * MINUTE);
    expect(await clock.limiter.admit(ip, username)).toBe(true);
    clock.advance(15 * MINUTE - 1);

    await pruneLoginFailures(clock.now());

    expect(await clock.limiter.admit(newIp(), username)).toBe(false);

    // 75 minutes after that 20th failure, nothing can depend on it.
    clock.advance(60 * MINUTE + 1);
    await pruneLoginFailures(clock.now());

    expect(await countFor(ip)).toBe(0);
  });
});

describe("when the limiter's storage is unavailable", () => {
  it("admits nothing: the attempt fails instead", async () => {
    const unreachable = new PrismaClient({
      adapter: new PrismaPg({ connectionString: "postgresql://nobody:x@127.0.0.1:1/none" }),
    });
    const down = createLoginLimiter(() => new Date(), unreachable);

    await expect(down.admit(newIp(), newUsername())).rejects.toThrow();
    // And the failure doesn't jam the queue for later attempts.
    expect(await startClock().limiter.admit(newIp(), newUsername())).toBe(true);
    await unreachable.$disconnect();
  });
});

describe("a successful login", () => {
  it("clears that username's failures from that IP, resetting the backoff", async () => {
    const clock = startClock();
    const ip = newIp();
    const username = newUsername();
    for (let i = 0; i < 5; i++) await clock.limiter.admit(ip, username);
    clock.advance(1 * SECOND);
    expect(await clock.limiter.admit(ip, username)).toBe(true);

    await clock.limiter.succeeded(ip, username);

    await failFromIp(clock, ip, 5);
    await expectBackoff(clock, ip, 1 * SECOND);
  });

  it("keeps the IP's failures against other usernames", async () => {
    const clock = startClock();
    const ip = newIp();
    const own = newUsername();
    await failFromIp(clock, ip, 4);

    // Signing into an account of one's own must not buy more guesses at others.
    expect(await clock.limiter.admit(ip, own)).toBe(true);
    await clock.limiter.succeeded(ip, own);

    await failFromIp(clock, ip, 1);
    expect(await clock.limiter.admit(ip, newUsername())).toBe(false);
  });
});
