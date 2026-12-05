/** Runs a task once one of the slots is free; waiting tasks start in the order they arrived. */
export type Semaphore = <T>(task: () => Promise<T>) => Promise<T>;

function createSemaphore(limit: number): Semaphore {
  let running = 0;
  const waiting: (() => void)[] = [];

  return async (task) => {
    if (running < limit) running++;
    else await new Promise<void>((start) => waiting.push(start));

    try {
      return await task();
    } finally {
      // The slot goes straight to the next in line, so a newcomer can't slip in ahead of it.
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

// On globalThis, not in module scope: Next can load a module more than once in one process (the
// login action and the Auth.js route are bundled apart), and each copy would get its own slots.
const shared = globalThis as unknown as { semaphores?: Map<string, Semaphore> };

/** The one semaphore of this name in the process. */
export function processSemaphore(name: string, limit: number): Semaphore {
  const semaphores = (shared.semaphores ??= new Map());
  let semaphore = semaphores.get(name);
  if (!semaphore) semaphores.set(name, (semaphore = createSemaphore(limit)));
  return semaphore;
}
