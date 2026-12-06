import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

// The production stack's promises (issue #31), read from docker-compose.yml as it ships. Whether
// the containers actually run under these settings can only be checked with Docker; see
// docs/deployment/production.md.

type Service = {
  image?: string;
  build?: unknown;
  ports?: unknown;
  user?: unknown;
  command?: unknown;
  networks?: string[];
  restart?: string;
  read_only?: boolean;
  cap_drop?: string[];
  cap_add?: string[];
  security_opt?: string[];
  privileged?: boolean;
  tmpfs?: string[];
  volumes?: string[];
  mem_limit?: string;
  cpus?: number;
  pids_limit?: number;
  environment?: Record<string, string>;
  healthcheck?: { test?: string[]; disable?: boolean };
  depends_on?: Record<string, { condition: string }>;
};

type Compose = {
  services: Record<string, Service>;
  networks: Record<string, { external?: boolean; internal?: boolean } | null>;
};

const root = path.resolve(__dirname, "../../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const source = read("docker-compose.yml");
const compose = parse(source, { merge: true }) as Compose;
const { services } = compose;
const all = Object.entries(services);

const APP_IMAGE =
  "ghcr.io/bennettsteg/mydaylab:${MYDAYLAB_IMAGE_TAG:-latest}";
const ONE_SHOT = ["migrate", "role-password"];
const SECRETS = ["POSTGRES_PASSWORD", "APP_RUNTIME_PASSWORD", "AUTH_SECRET", "VAPID_PRIVATE_KEY"];

describe("the production compose stack", () => {
  it("is the app, the worker, the two one-shot steps and the database", () => {
    expect(Object.keys(services).sort()).toEqual(
      ["migrate", "mydaylab", "mydaylab-db", "role-password", "worker"],
    );
  });

  it("runs the application image at `latest` unless a rollback pins a SHA, and builds nothing", () => {
    for (const name of ["mydaylab", "worker", "migrate"]) {
      expect(services[name].image, name).toBe(APP_IMAGE);
    }
    for (const [name, service] of all) {
      expect(service.build, name).toBeUndefined();
    }
  });

  it("pins Postgres to an exact version, so only the application image moves on its own", () => {
    for (const name of ["mydaylab-db", "role-password"]) {
      expect(services[name].image, name).toMatch(/^postgres:17\.\d+-alpine$/);
    }
    for (const [name, service] of all) {
      if (name === "mydaylab-db" || name === "role-password") continue;
      expect(service.image, name).toBe(APP_IMAGE);
    }
  });

  it("publishes no ports", () => {
    for (const [name, service] of all) {
      expect(service.ports, name).toBeUndefined();
    }
  });

  it("puts only the app on the tunnel's network, and every service on the internal one", () => {
    expect(compose.networks.web).toMatchObject({ external: true });
    expect(compose.networks.internal).toMatchObject({ internal: true });
    for (const [name, service] of all) {
      expect(service.networks, name).toContain("internal");
      expect(service.networks?.includes("web"), name).toBe(name === "mydaylab");
    }
    expect(services["mydaylab-db"].networks).toEqual(["internal"]);
  });

  it("gives only the worker a way out for push, on a network of its own", () => {
    expect(compose.networks.egress?.external).toBeFalsy();
    expect(compose.networks.egress?.internal).toBeFalsy();
    for (const [name, service] of all) {
      expect(service.networks?.includes("egress"), name).toBe(name === "worker");
    }
  });

  it("locks every service down", () => {
    for (const [name, service] of all) {
      expect(service.security_opt, name).toEqual(["no-new-privileges:true"]);
      expect(service.cap_drop, name).toEqual(["ALL"]);
      expect(service.read_only, name).toBe(true);
      expect(service.privileged, name).toBeUndefined();
    }
  });

  it("gives back capabilities only to the database, and only what its privilege drop needs", () => {
    for (const [name, service] of all) {
      expect(service.cap_add, name).toEqual(
        name === "mydaylab-db" ? ["SETUID", "SETGID", "DAC_READ_SEARCH"] : undefined,
      );
    }
  });

  it("restarts the long-running services, and never loops a one-shot step", () => {
    for (const [name, service] of all) {
      expect(service.restart, name).toBe(ONE_SHOT.includes(name) ? "no" : "unless-stopped");
    }
  });

  it.each([
    ["mydaylab", "512m", 1.0, 200],
    ["worker", "256m", 0.5, 100],
    ["migrate", "512m", 1.0, 100],
    ["role-password", "512m", 1.0, 100],
    ["mydaylab-db", "512m", 1.0, 200],
  ])("limits %s", (name, memory, cpus, pids) => {
    expect(services[name].mem_limit).toBe(memory);
    expect(services[name].cpus).toBe(cpus);
    expect(services[name].pids_limit).toBe(pids);
  });

  it("writes only to the database volume and to size-limited tmpfs", () => {
    for (const [name, service] of all) {
      expect(service.volumes ?? [], name).toEqual(
        name === "mydaylab-db" ? ["mydaylab-db-data:/var/lib/postgresql/data"] : [],
      );
      for (const mount of service.tmpfs ?? []) {
        expect(mount, name).toMatch(/:(.*,)?size=\d+m(,|$)/);
      }
    }
    expect(services.mydaylab.tmpfs?.some((m) => m.startsWith("/app/.next/cache:"))).toBe(true);
  });

  it("covers the Postgres image's declared volume wherever that image isn't the database", () => {
    // Otherwise Docker gives the container a writable volume on disk, read_only or not.
    expect(services["role-password"].tmpfs).toContain("/var/lib/postgresql/data:size=1m");
  });

  it("limits the database's connections and buffers", () => {
    expect(services["mydaylab-db"].command).toEqual(
      ["postgres", "-c", "max_connections=20", "-c", "shared_buffers=128MB"],
    );
  });

  it("leaves the database's user to the image, and runs the password step unprivileged", () => {
    expect(services["mydaylab-db"].user).toBeUndefined();
    expect(services["role-password"].user).toBe("postgres");
    // The Node services take the application image's own non-root user.
    for (const name of ["mydaylab", "worker", "migrate"]) {
      expect(services[name].user, name).toBeUndefined();
    }
  });

  it("checks the app's health endpoint and the database's readiness over TCP", () => {
    expect(services.mydaylab.healthcheck?.test?.join(" ")).toContain(
      "http://127.0.0.1:3000/api/health",
    );
    // Over TCP: the temporary server of a first initialisation only listens on the socket.
    expect(services["mydaylab-db"].healthcheck?.test?.join(" ")).toMatch(
      /pg_isready -h 127\.0\.0\.1/,
    );
    // The image's own HEALTHCHECK is the web app's, and would fail in these.
    expect(services.worker.healthcheck?.disable).toBe(true);
    expect(services.migrate.healthcheck?.disable).toBe(true);
  });

  it("starts the app and worker only once the database is up and prepared", () => {
    for (const name of ["mydaylab", "worker"]) {
      expect(services[name].depends_on, name).toEqual({
        "mydaylab-db": { condition: "service_healthy" },
        migrate: { condition: "service_completed_successfully" },
        "role-password": { condition: "service_completed_successfully" },
      });
    }
    expect(services.migrate.depends_on).toEqual({
      "mydaylab-db": { condition: "service_healthy" },
    });
    expect(services["role-password"].depends_on).toEqual({
      "mydaylab-db": { condition: "service_healthy" },
      migrate: { condition: "service_completed_successfully" },
    });
  });

  it.each(SECRETS)("refuses to start without %s, wherever it is used", (secret) => {
    const references = source.match(new RegExp(`(?<!\\$)\\$\\{${secret}[^}]*\\}`, "g")) ?? [];
    expect(references.length).toBeGreaterThan(0);
    for (const reference of references) {
      expect(reference).toBe(`\${${secret}:?${secret} missing}`);
    }
  });

  it("lists every variable it reads in .env.example, with no values", () => {
    // `$$` is a literal dollar sign for a shell inside a container, not a compose variable.
    const used = [...source.replaceAll("$$", "").matchAll(/\$\{([A-Z0-9_]+)/g)].map((m) => m[1]);
    const assignments = read(".env.example")
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#"));
    for (const line of assignments) {
      expect(line).toMatch(/^[A-Z0-9_]+=$/);
    }
    const listed = assignments.map((line) => line.slice(0, -1));
    expect(listed).toEqual(expect.arrayContaining([...new Set(used)]));
  });

  it("ships the tools the application image runs as production dependencies", () => {
    // The image installs with --omit=dev, and CI builds it without ever running these.
    const { dependencies } = JSON.parse(read("package.json"));
    expect(Object.keys(dependencies)).toEqual(
      expect.arrayContaining(["prisma", "tsx", "dotenv"]),
    );
  });
});
