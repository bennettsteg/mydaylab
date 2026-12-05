import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { verifyPassword } from "./password";
import { bootstrapOwner, createAccount, disableAccount, enableAccount, isBootstrapped, setPassword } from "./store";

// Live-database tests: the single User row this app expects is created fresh in beforeEach
// and removed in afterAll, since bootstrap state is global (not scoped to one test user id).

const RUN = `${process.pid}-${Date.now()}`;
const USER_ID = `account-store-test-${RUN}`;

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: USER_ID } });
  await prisma.user.create({ data: { id: USER_ID } });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: USER_ID } });
  await prisma.$disconnect();
});

describe("bootstrapOwner", () => {
  it("sets credentials on the existing single user row", async () => {
    expect(await isBootstrapped()).toBe(false);

    await bootstrapOwner("owner", "first-password");

    expect(await isBootstrapped()).toBe(true);
    const user = await prisma.user.findUnique({ where: { id: USER_ID } });
    expect(user?.username).toBe("owner");
    expect(await verifyPassword(user!.passwordHash!, "first-password")).toBe(true);
  });

  it("picks the row that holds the dashboard's data when there is more than one", async () => {
    // Sorts before USER_ID, so choosing by id alone would take it.
    const emptyId = `aaa-account-store-empty-${RUN}`;
    await prisma.user.create({ data: { id: emptyId } });
    await prisma.course.create({
      data: { userId: USER_ID, name: "Biology", daysOfWeek: [], startTime: "", endTime: "" },
    });

    try {
      await bootstrapOwner("owner", "first-password");

      expect((await prisma.user.findUnique({ where: { id: USER_ID } }))?.username).toBe("owner");
      expect((await prisma.user.findUnique({ where: { id: emptyId } }))?.username).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: emptyId } });
    }
  });

  it("refuses to run again once an owner already has credentials", async () => {
    await bootstrapOwner("owner", "first-password");

    await expect(bootstrapOwner("someone-else", "second-password")).rejects.toThrow(
      "Bootstrap already completed",
    );

    const user = await prisma.user.findUnique({ where: { id: USER_ID } });
    expect(user?.username).toBe("owner");
    expect(await verifyPassword(user!.passwordHash!, "first-password")).toBe(true);
  });
});

describe("createAccount", () => {
  const SECOND_USER_USERNAME = `second-owner-${RUN}`;

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { username: SECOND_USER_USERNAME } });
  });

  it("inserts a genuinely new row rather than reusing the existing one", async () => {
    await bootstrapOwner("owner", "first-password");

    await createAccount(SECOND_USER_USERNAME, "second-password");

    const created = await prisma.user.findUnique({ where: { username: SECOND_USER_USERNAME } });
    expect(created).not.toBeNull();
    expect(created!.id).not.toBe(USER_ID);
    expect(await verifyPassword(created!.passwordHash!, "second-password")).toBe(true);

    const original = await prisma.user.findUnique({ where: { id: USER_ID } });
    expect(original?.username).toBe("owner");
  });
});

describe("setPassword", () => {
  it("updates the password hash and increments sessionVersion each time", async () => {
    await bootstrapOwner("owner", "first-password");
    expect((await prisma.user.findUnique({ where: { id: USER_ID } }))?.sessionVersion).toBe(0);

    await setPassword("owner", "second-password");

    let user = await prisma.user.findUnique({ where: { id: USER_ID } });
    expect(user?.sessionVersion).toBe(1);
    expect(await verifyPassword(user!.passwordHash!, "second-password")).toBe(true);

    await setPassword("owner", "third-password");

    user = await prisma.user.findUnique({ where: { id: USER_ID } });
    expect(user?.sessionVersion).toBe(2);
    expect(await verifyPassword(user!.passwordHash!, "third-password")).toBe(true);
  });
});

describe("registered devices", () => {
  const OTHER_ID = `account-store-other-${RUN}`;

  const addDevice = (userId: string, name: string) =>
    prisma.pushSubscription.create({
      data: { userId, endpoint: `https://push.example/${RUN}/${name}`, p256dh: "p", auth: "a" },
    });
  const devicesOf = (userId: string) => prisma.pushSubscription.count({ where: { userId } });

  beforeEach(async () => {
    await prisma.user.deleteMany({ where: { id: OTHER_ID } });
    await bootstrapOwner("owner", "first-password");
    await prisma.user.create({ data: { id: OTHER_ID } });
    await addDevice(USER_ID, "phone");
    await addDevice(USER_ID, "laptop");
    await addDevice(OTHER_ID, "other");
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: OTHER_ID } });
  });

  it("are all removed by a new password, for that account only", async () => {
    await setPassword("owner", "second-password");

    expect(await devicesOf(USER_ID)).toBe(0);
    expect(await devicesOf(OTHER_ID)).toBe(1);
  });

  it("are kept through disabling and enabling", async () => {
    await disableAccount("owner");
    await enableAccount("owner");

    expect(await devicesOf(USER_ID)).toBe(2);
  });
});

describe("disableAccount and enableAccount", () => {
  it("toggle disabled and increment sessionVersion each time", async () => {
    await bootstrapOwner("owner", "first-password");

    await disableAccount("owner");
    let user = await prisma.user.findUnique({ where: { id: USER_ID } });
    expect(user?.disabled).toBe(true);
    expect(user?.sessionVersion).toBe(1);

    await enableAccount("owner");
    user = await prisma.user.findUnique({ where: { id: USER_ID } });
    expect(user?.disabled).toBe(false);
    expect(user?.sessionVersion).toBe(2);
  });
});
