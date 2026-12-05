import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Live-database tests (needs a reachable DATABASE_URL with every migration applied): what the
// `app_runtime` role, which the app, the worker and the account CLI connect as, may and may not
// do. They use SET ROLE, so no password is needed or changed (roles are cluster-wide), and every
// statement runs in a transaction that is rolled back.

const PERMISSION_DENIED = "42501";

const client = new Client({ connectionString: process.env.DATABASE_URL });

beforeAll(async () => {
  await client.connect();
  await client.query("SET ROLE app_runtime");
});

afterAll(async () => {
  await client.end();
});

/** Runs the statement as app_runtime and returns the SQLSTATE it failed with, or "allowed". */
async function attempt(sql: string): Promise<string> {
  await client.query("BEGIN");
  try {
    await client.query(sql);
    return "allowed";
  } catch (error) {
    return (error as { code: string }).code;
  } finally {
    await client.query("ROLLBACK");
  }
}

describe("the app_runtime role", () => {
  it.each([
    `INSERT INTO "User" ("id") VALUES ('app-role-test')`,
    `SELECT * FROM "User"`,
    `UPDATE "User" SET "disabled" = "disabled"`,
    `DELETE FROM "User" WHERE "id" = 'app-role-test'`,
  ])("can do ordinary data operations: %s", async (sql) => {
    expect(await attempt(sql)).toBe("allowed");
  });

  it.each([
    `SELECT * FROM "_prisma_migrations"`,
    `INSERT INTO "_prisma_migrations" ("id", "checksum", "migration_name") VALUES ('x', 'x', 'x')`,
    `UPDATE "_prisma_migrations" SET "rolled_back_at" = now()`,
    `DELETE FROM "_prisma_migrations"`,
  ])("cannot touch the migration history: %s", async (sql) => {
    expect(await attempt(sql)).toBe(PERMISSION_DENIED);
  });

  it.each([
    `CREATE TABLE app_role_probe (id int)`,
    `ALTER TABLE "User" ADD COLUMN app_role_probe int`,
    `DROP TABLE "Link"`,
    `TRUNCATE "Link"`,
    `CREATE INDEX app_role_probe ON "Link" ("id")`,
    `CREATE SCHEMA app_role_probe`,
    `CREATE ROLE app_role_probe`,
    `ALTER ROLE app_runtime SUPERUSER`,
    `ALTER ROLE app_runtime CREATEDB`,
  ])("cannot change the schema or its own privileges: %s", async (sql) => {
    expect(await attempt(sql)).toBe(PERMISSION_DENIED);
  });
});
