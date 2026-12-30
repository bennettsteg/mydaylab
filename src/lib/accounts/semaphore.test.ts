import { describe, expect, it, vi } from "vitest";

import { processSemaphore } from "./semaphore";

function manualTasks() {
  const started: number[] = [];
  const finishers: (() => void)[] = [];
  const task = (id: number) => () =>
    new Promise<number>((resolve) => {
      started.push(id);
      finishers[id] = () => resolve(id);
    });
  return { started, finish: (id: number) => finishers[id](), task };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe("processSemaphore", () => {
  it("runs no more than the limit at once, the rest in the order they arrived", async () => {
    const run = processSemaphore("order", 2);
    const { started, finish, task } = manualTasks();
    const results = [0, 1, 2, 3].map((id) => run(task(id)));
    await settle();
    expect(started).toEqual([0, 1]);

    finish(1);
    await settle();
    expect(started).toEqual([0, 1, 2]);

    finish(0);
    await settle();
    finish(2);
    finish(3);
    expect(await Promise.all(results)).toEqual([0, 1, 2, 3]);
  });

  it("hands a freed slot to the next waiter, so a newcomer queues behind everyone waiting", async () => {
    const run = processSemaphore("hand-off", 1);
    const { started, finish, task } = manualTasks();
    const queued = [0, 1, 2].map((id) => run(task(id)));
    await settle();
    finish(0);
    await settle();
    expect(started).toEqual([0, 1]);

    const newcomer = run(task(3));
    await settle();
    expect(started).toEqual([0, 1]);

    finish(1);
    await settle();
    expect(started).toEqual([0, 1, 2]);

    finish(2);
    await settle();
    finish(3);
    expect(await Promise.all([...queued, newcomer])).toEqual([0, 1, 2, 3]);
  });

  it("frees the slot when a task fails", async () => {
    const run = processSemaphore("failure", 1);

    await expect(run(() => Promise.reject(new Error("boom")))).rejects.toThrow("boom");

    expect(await run(async () => "next")).toBe("next");
  });

  it("is one queue per name, however many times the module is loaded", async () => {
    const { started, finish, task } = manualTasks();
    const first = processSemaphore("shared", 1)(task(0));
    vi.resetModules();
    const reloaded = await import("./semaphore");
    const second = reloaded.processSemaphore("shared", 1)(task(1));
    await settle();
    expect(started).toEqual([0]);

    finish(0);
    await settle();
    finish(1);
    await Promise.all([first, second]);
  });
});
