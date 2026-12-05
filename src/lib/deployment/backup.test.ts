import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

// The nightly backup script (issue #32), run as it ships with stand-ins for `docker` and `restic`.
// Whether the real tools behave as the stand-ins do can only be checked with Docker; see
// docs/deployment/backups.md.

const root = path.resolve(__dirname, "../../..");
const script = path.join(root, "deploy/backup/studydesk-backup.sh").replaceAll("\\", "/");

// Linux and Git Bash have `sh`; a bare Windows shell may not.
const hasSh = spawnSync("sh", ["-c", "exit 0"]).status === 0;

// `docker`: records its arguments; `pg_dump` prints a dump, `pg_restore` reads one.
const DOCKER = `#!/bin/sh
echo "docker $*" >>"$FAKE/calls"
pwd >>"$FAKE/folders"
case "$*" in
  *pg_dump*)
    printf 'the dump'
    if [ -n "\${FAKE_DUMP_SIGNAL:-}" ]; then kill -s "$FAKE_DUMP_SIGNAL" "$PPID"; fi
    exit "\${FAKE_DUMP_EXIT:-0}"
    ;;
  *pg_restore*)
    cat >"$FAKE/verified"
    exit "\${FAKE_VERIFY_EXIT:-0}"
    ;;
esac
exit 99
`;

// `restic`: records its arguments and keeps a copy of the file it was asked to back up.
const RESTIC = `#!/bin/sh
echo "restic $*" >>"$FAKE/calls"
for last; do :; done
cp "$last" "$FAKE/uploaded"
exit "\${FAKE_RESTIC_EXIT:-0}"
`;

let work: string;
let fake: string;
let state: string;

beforeEach(() => {
  work = mkdtempSync(path.join(tmpdir(), "studydesk-backup-")).replaceAll("\\", "/");
  fake = `${work}/fake`;
  state = `${work}/state`;
  mkdirSync(fake);
  mkdirSync(state);
  for (const [name, body] of [["docker", DOCKER], ["restic", RESTIC]]) {
    writeFileSync(`${fake}/${name}`, body);
    chmodSync(`${fake}/${name}`, 0o755);
  }
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

function backup(env: Record<string, string> = {}) {
  // Windows spells the variable `Path`.
  const pathKey = Object.keys(process.env).find((key) => key.toUpperCase() === "PATH") ?? "PATH";
  return spawnSync("sh", [script], {
    encoding: "utf8",
    env: {
      ...process.env,
      [pathKey]: `${fake}${path.delimiter}${process.env[pathKey]}`,
      FAKE: fake,
      STATE_DIRECTORY: state,
      RESTIC_REPOSITORY: "/nowhere",
      RESTIC_PASSWORD: "not-a-real-password",
      ...env,
    },
  });
}

const calls = () =>
  existsSync(`${fake}/calls`) ? readFileSync(`${fake}/calls`, "utf8").trim().split("\n") : [];
const resticCalls = () => calls().filter((call) => call.startsWith("restic "));
const read = (file: string) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);

describe.skipIf(!hasSh)("the nightly backup script", () => {
  it("backs the dump up with restic, then deletes the staging file", () => {
    const run = backup();

    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    expect(read(`${fake}/uploaded`)).toBe("the dump");
    expect(resticCalls()).toEqual([
      `restic backup --retry-lock 30m --host studydesk --tag studydesk-db ${state}/studydesk.dump`,
    ]);
    expect(existsSync(`${state}/studydesk.dump`)).toBe(false);
    expect(existsSync(`${state}/studydesk.dump.partial`)).toBe(false);
    expect(run.stdout).toContain("backup complete");
  });

  it("reaches the database by project name alone, so compose reads no file and needs no secret", () => {
    backup();

    const dockerCalls = calls().filter((call) => call.startsWith("docker "));
    expect(dockerCalls.length).toBeGreaterThan(0);
    for (const call of dockerCalls) {
      expect(call).toMatch(/^docker compose --project-name studydesk exec -T studydesk-db /);
    }
  });

  // Even with a project name, compose reads a `.env` in the folder it is run from.
  it("runs compose from /, so the stack's .env is never in reach", () => {
    backup();

    expect(new Set(read(`${fake}/folders`)?.trim().split("\n"))).toEqual(new Set(["/"]));
  });

  it.each([
    ["pg_dump fails", { FAKE_DUMP_EXIT: "1" }],
    ["the dump can't be read back", { FAKE_VERIFY_EXIT: "1" }],
  ])("uploads and leaves nothing when %s", (_, env) => {
    const run = backup(env);

    expect(run.status).not.toBe(0);
    expect(run.stdout).not.toContain("backup complete");
    expect(resticCalls()).toEqual([]);
    expect(existsSync(`${state}/studydesk.dump`)).toBe(false);
    expect(existsSync(`${state}/studydesk.dump.partial`)).toBe(false);
  });

  // 1 is restic's "no snapshot made", 3 its "snapshot is incomplete".
  it.each(["1", "3"])("reports failure and keeps the dump when restic exits %s", (code) => {
    const run = backup({ FAKE_RESTIC_EXIT: code });

    expect(run.status).toBe(Number(code));
    expect(run.stdout).not.toContain("backup complete");
    expect(read(`${state}/studydesk.dump`)).toBe("the dump");
    expect(existsSync(`${state}/studydesk.dump.partial`)).toBe(false);
  });

  it("keeps a dump that was never uploaded when the next night's dump fails", () => {
    writeFileSync(`${state}/studydesk.dump`, "last night's dump");

    backup({ FAKE_DUMP_EXIT: "1" });

    expect(read(`${state}/studydesk.dump`)).toBe("last night's dump");
  });

  it("removes the half-written dump when it is stopped part-way", () => {
    // As systemd does on a timeout or shutdown: SIGTERM while pg_dump is running.
    const run = backup({ FAKE_DUMP_SIGNAL: "TERM" });

    expect(run.status).not.toBe(0);
    expect(resticCalls()).toEqual([]);
    expect(existsSync(`${state}/studydesk.dump.partial`)).toBe(false);
  });
});

describe("what the nightly backup installs", () => {
  const file = (name: string) => readFileSync(path.join(root, name), "utf8");
  const setting = (unit: string, key: string) =>
    [...file(`deploy/backup/${unit}`).matchAll(new RegExp(`^${key}=(.*)$`, "gm"))].map((m) => m[1]);
  const SERVICE = "studydesk-backup.service";
  const TIMER = "studydesk-backup.timer";
  const BACKUP_VARIABLES = [
    "RESTIC_REPOSITORY",
    "RESTIC_PASSWORD",
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "AWS_DEFAULT_REGION",
  ];

  it("runs the script as a one-shot, with its secrets from a host file that must exist", () => {
    expect(setting(SERVICE, "Type")).toEqual(["oneshot"]);
    expect(setting(SERVICE, "ExecStart")).toEqual(["/usr/local/sbin/studydesk-backup"]);
    // No leading `-`: a missing file fails the run instead of being skipped.
    expect(setting(SERVICE, "EnvironmentFile")).toEqual(["/etc/studydesk-backup.env"]);
  });

  it("keeps the staging directory to root", () => {
    expect(setting(SERVICE, "StateDirectory")).toEqual(["studydesk-backup"]);
    expect(setting(SERVICE, "StateDirectoryMode")).toEqual(["0700"]);
    expect(setting(SERVICE, "UMask")).toEqual(["0077"]);
  });

  it("runs every night, catching up after the VM was off", () => {
    expect(setting(TIMER, "OnCalendar")).toEqual([expect.stringMatching(/^\*-\*-\* \d\d:\d\d:00$/)]);
    expect(setting(TIMER, "Persistent")).toEqual(["true"]);
    expect(setting(TIMER, "WantedBy")).toEqual(["timers.target"]);
  });

  it("lists the secret file's variables with no values", () => {
    const lines = file("deploy/backup/studydesk-backup.env.example")
      .split("\n")
      .filter((line) => line && !line.startsWith("#"));
    expect(lines).toEqual(BACKUP_VARIABLES.map((name) => `${name}=`));
  });

  it("keeps the backup's secrets out of the application's stack", () => {
    for (const name of BACKUP_VARIABLES) {
      expect(file("docker-compose.yml"), name).not.toContain(name);
      expect(file(".env.example"), name).not.toContain(name);
    }
  });

  it("checks out with LF endings, as the server needs", () => {
    expect(file(".gitattributes")).toMatch(/^deploy\/\*\* text eol=lf\r?$/m);
  });
});
