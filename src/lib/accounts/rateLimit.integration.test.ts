import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, describe, expect, it } from "vitest";

import { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

import { createLoginLimiter, pruneLoginFailures } from "./rateLimit";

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

async function failFromIp({ limiter }: Clock, ip: string, count: number) {
  for (let i = 0; i < count; i++) {
    expect(await limiter.admitAndRecordFailure(ip, newUsername())).toBe(true);
  }
}

async function expectBackoffThenFail(clock: Clock, ip: string, delay: number) {
  clock.advance(delay - 1);
  expect(await clock.limiter.admitAndRecordFailure(ip, newUsername())).toBe(false);
  clock.advance(1);
  expect(await clock.limiter.admitAndRecordFailure(ip, newUsername())).toBe(true);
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
      await expectBackoffThenFail(clock, ip, seconds * SECOND);
    }
  });

  it("stays at 5 minutes for as long as the failures keep coming", async () => {
    const clock = startClock();
    const ip = newIp();
    await failFromIp(clock, ip, 5);
    for (const seconds of [1, 2, 4, 8, 16, 32, 64, 128, 256]) {
      await expectBackoffThenFail(clock, ip, seconds * SECOND);
    }

    for (let i = 0; i < 30; i++) {
      await pruneLoginFailures(clock.now());
      await expectBackoffThenFail(clock, ip, 5 * MINUTE);
    }
  });

  it("ends after 15 minutes without a failure", async () => {
    const clock = startClock();
    const ip = newIp();
    await failFromIp(clock, ip, 5);
    await expectBackoffThenFail(clock, ip, 1 * SECOND);
    clock.advance(15 * MINUTE);

    await failFromIp(clock, ip, 5);
    await expectBackoffThenFail(clock, ip, 1 * SECOND);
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

    await failFromIp(clock, ip, 5);
    await expectBackoffThenFail(clock, ip, 1 * SECOND);
  });
});

async function failForUsername({ limiter }: Clock, username: string, count: number) {
  for (let i = 0; i < count; i++) {
    expect(await limiter.admitAndRecordFailure(newIp(), username)).toBe(true);
  }
}

describe("per-username deny window", () => {
  it("opens for 15 minutes after the 20th failure, whichever IPs they came from", async () => {
    const clock = startClock();
    const username = newUsername();
    await failForUsername(clock, username, 20);

    expect(await clock.limiter.admitAndRecordFailure(newIp(), username)).toBe(false);
    clock.advance(15 * MINUTE - 1);
    expect(await clock.limiter.admitAndRecordFailure(newIp(), username)).toBe(false);
    clock.advance(1);
    expect(await clock.limiter.admitAndRecordFailure(newIp(), username)).toBe(true);
  });

  it("reopens on a further failure within the hour", async () => {
    const clock = startClock();
    const username = newUsername();
    await failForUsername(clock, username, 20);
    clock.advance(15 * MINUTE);
    await failForUsername(clock, username, 1);

    expect(await clock.limiter.admitAndRecordFailure(newIp(), username)).toBe(false);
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

    await failForUsername(clock, username, 1);
    await failForUsername(clock, username, 1);
    expect(await clock.limiter.admitAndRecordFailure(newIp(), username)).toBe(false);
  });
});

describe("an attempt the limiter refuses", () => {
  it("doesn't lengthen the IP's backoff", async () => {
    const clock = startClock();
    const ip = newIp();
    await failFromIp(clock, ip, 5);

    for (let i = 0; i < 30; i++) {
      expect(await clock.limiter.admitAndRecordFailure(ip, newUsername())).toBe(false);
    }

    await expectBackoffThenFail(clock, ip, 1 * SECOND);
    await expectBackoffThenFail(clock, ip, 2 * SECOND);
  });

  it("doesn't count toward the username when the IP's backoff refused it", async () => {
    const clock = startClock();
    const ip = newIp();
    const username = newUsername();
    await failFromIp(clock, ip, 5);

    for (let i = 0; i < 30; i++) await clock.limiter.admitAndRecordFailure(ip, username);

    await failForUsername(clock, username, 20);
  });

  it("doesn't count toward the IP, or extend the window, when the username refused it", async () => {
    const clock = startClock();
    const ip = newIp();
    const username = newUsername();
    await failForUsername(clock, username, 20);

    clock.advance(10 * MINUTE);
    for (let i = 0; i < 30; i++) {
      expect(await clock.limiter.admitAndRecordFailure(ip, username)).toBe(false);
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
      Array.from({ length: 40 }, () => limiter.admitAndRecordFailure(ip, newUsername())),
    );

    expect(admitted(answers)).toBe(5);
  });

  it("gets no more than 20 attempts at one username, even across limiter instances", async () => {
    const first = startClock().limiter;
    const second = startClock().limiter;
    const username = newUsername();

    const answers = await Promise.all(
      Array.from({ length: 60 }, (_, i) =>
        (i % 2 ? first : second).admitAndRecordFailure(newIp(), username),
      ),
    );

    expect(admitted(answers)).toBe(20);
  });
});

describe("a simultaneous burst across separate database connection pools", () => {
  function newPool() {
    return new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 4 }),
    });
  }

  it("gets no more than 5 attempts out of one IP, as with several app processes", async () => {
    const pools = [newPool(), newPool(), newPool()];
    try {
      const frozen = new Date();
      const limiters = pools.map((pool) => createLoginLimiter(() => frozen, pool));
      const ip = newIp();

      const answers = await Promise.all(
        Array.from({ length: 30 }, (_, i) =>
          limiters[i % limiters.length].admitAndRecordFailure(ip, newUsername()),
        ),
      );

      expect(answers.filter(Boolean)).toHaveLength(5);
    } finally {
      await Promise.all(pools.map((pool) => pool.$disconnect()));
    }
  });
});

describe("pruning", () => {
  const countFor = (ip: string) => prisma.loginFailure.count({ where: { ip } });

  it("deletes failures once no limit can still depend on them, and no sooner", async () => {
    const clock = startClock();
    const ip = newIp();
    const username = newUsername();
    for (let i = 0; i < 19; i++) await clock.limiter.admitAndRecordFailure(newIp(), username);
    clock.advance(59 * MINUTE);
    expect(await clock.limiter.admitAndRecordFailure(ip, username)).toBe(true);
    clock.advance(15 * MINUTE - 1);

    await pruneLoginFailures(clock.now());

    expect(await clock.limiter.admitAndRecordFailure(newIp(), username)).toBe(false);

    clock.advance(60 * MINUTE + 1);
    await pruneLoginFailures(clock.now());

    expect(await countFor(ip)).toBe(0);
  });
});

describe("when the limiter's storage is unavailable", () => {
  async function attemptWithStorageDown() {
    const unreachable = new PrismaClient({
      adapter: new PrismaPg({ connectionString: "postgresql://nobody:x@127.0.0.1:1/none" }),
    });
    try {
      const down = createLoginLimiter(() => new Date(), unreachable);
      return await down.admitAndRecordFailure(newIp(), newUsername());
    } finally {
      await unreachable.$disconnect();
    }
  }

  it("admits nothing: the attempt fails instead", async () => {
    await expect(attemptWithStorageDown()).rejects.toThrow();
  });

  it("doesn't jam the admission queue for the attempts after it", async () => {
    await expect(attemptWithStorageDown()).rejects.toThrow();

    expect(await startClock().limiter.admitAndRecordFailure(newIp(), newUsername())).toBe(true);
  });
});

describe("a successful login", () => {
  it("clears that username's failures from that IP, resetting the backoff", async () => {
    const clock = startClock();
    const ip = newIp();
    const username = newUsername();
    for (let i = 0; i < 5; i++) await clock.limiter.admitAndRecordFailure(ip, username);
    clock.advance(1 * SECOND);
    expect(await clock.limiter.admitAndRecordFailure(ip, username)).toBe(true);

    await clock.limiter.forgiveFailures(ip, username);

    await failFromIp(clock, ip, 5);
    await expectBackoffThenFail(clock, ip, 1 * SECOND);
  });

  it("keeps the IP's failures against other usernames", async () => {
    const clock = startClock();
    const ip = newIp();
    const own = newUsername();
    await failFromIp(clock, ip, 4);

    expect(await clock.limiter.admitAndRecordFailure(ip, own)).toBe(true);
    await clock.limiter.forgiveFailures(ip, own);

    await failFromIp(clock, ip, 1);
    expect(await clock.limiter.admitAndRecordFailure(ip, newUsername())).toBe(false);
  });
});
