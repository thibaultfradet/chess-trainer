import { describe, expect, it } from "vitest";
import { EngineCancelledError, EngineDisposedError } from "./EngineClient.ts";
import { EnginePool, type PooledEngine } from "./EnginePool.ts";

/** Fake engine: counts its calls; `search()` waits for `stop()` or `finish()`. */
class FakeEngine implements PooledEngine {
  readonly name: string;
  initCalls = 0;
  stopCalls = 0;
  disposed = false;
  private pending: ((value: string) => void) | null = null;

  constructor(name: string) {
    this.name = name;
  }

  async init(): Promise<void> {
    this.initCalls += 1;
  }

  search(): Promise<string> {
    return new Promise((resolve) => (this.pending = resolve));
  }

  get searching(): boolean {
    return this.pending !== null;
  }

  finish(result = this.name): void {
    const pending = this.pending;
    this.pending = null;
    pending?.(result);
  }

  async stop(): Promise<void> {
    this.stopCalls += 1;
    this.finish(`${this.name} stopped`);
  }

  dispose(): void {
    this.disposed = true;
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(size: number) {
  const engines = Array.from(
    { length: size },
    (_, i) => new FakeEngine(`e${i}`),
  );
  return { engines, pool: new EnginePool(engines) };
}

describe("EnginePool", () => {
  it("starts every engine at once", () => {
    const { engines, pool } = setup(4);
    expect(pool.size).toBe(4);
    expect(engines.map((e) => e.initCalls)).toEqual([1, 1, 1, 1]);
  });

  it("needs at least one engine", () => {
    expect(() => new EnginePool([])).toThrow("at least one engine");
  });

  it("runs at most one job per engine, in their call order", async () => {
    const { engines, pool } = setup(2);
    const started: string[] = [];
    let running = 0;
    let maxRunning = 0;
    const results = [1, 2, 3, 4, 5].map((n) =>
      pool.run(async (engine) => {
        started.push(`${n}:${engine.name}`);
        running += 1;
        maxRunning = Math.max(maxRunning, running);
        const result = await engine.search();
        running -= 1;
        return `${n}:${result}`;
      }),
    );
    await tick();
    expect(started).toEqual(["1:e0", "2:e1"]);

    // The second engine is free first: the third job goes to it.
    engines[1]!.finish();
    await tick();
    expect(started).toEqual(["1:e0", "2:e1", "3:e1"]);
    engines[0]!.finish();
    await tick();
    engines[0]!.finish();
    await tick();
    engines[1]!.finish();
    await tick();
    expect(started).toEqual(["1:e0", "2:e1", "3:e1", "4:e0", "5:e0"]);
    engines[0]!.finish();

    await expect(Promise.all(results)).resolves.toEqual([
      "1:e0",
      "2:e1",
      "3:e1",
      "4:e0",
      "5:e0",
    ]);
    expect(maxRunning).toBe(2);
  });

  it("fails only the job of a failing engine, which takes the next job", async () => {
    const { engines, pool } = setup(2);
    const failing = pool.run(async () => {
      throw new Error("wasm load failed");
    });
    const other = pool.run((engine) => engine.search());
    const next = pool.run(async (engine) => engine.name);
    await expect(failing).rejects.toThrow("wasm load failed");
    await expect(next).resolves.toBe("e0");
    engines[1]!.finish();
    await expect(other).resolves.toBe("e1");
  });

  it("stop() stops the running searches and drops the queued jobs", async () => {
    const { engines, pool } = setup(2);
    const running = [pool.run((e) => e.search()), pool.run((e) => e.search())];
    const queued = pool.run((e) => e.search());
    await tick();

    await pool.stop();
    expect(engines.map((e) => e.stopCalls)).toEqual([1, 1]);
    await expect(Promise.all(running)).resolves.toEqual([
      "e0 stopped",
      "e1 stopped",
    ]);
    await expect(queued).rejects.toBeInstanceOf(EngineCancelledError);

    // The pool stays usable.
    const later = pool.run(async (engine) => engine.name);
    await expect(later).resolves.toBe("e0");
  });

  it("keepOne() keeps the first engine and disposes the others", async () => {
    const { engines, pool } = setup(4);
    const running = pool.run((e) => e.search());
    const others = [1, 2, 3].map(() => pool.run((e) => e.search()));
    const queued = pool.run((e) => e.search());
    await tick();

    expect(pool.keepOne()).toBe(engines[0]);
    expect(engines.map((e) => e.disposed)).toEqual([false, true, true, true]);
    await expect(queued).rejects.toBeInstanceOf(EngineDisposedError);
    await expect(pool.run((e) => e.search())).rejects.toBeInstanceOf(
      EngineDisposedError,
    );
    expect(() => pool.keepOne()).toThrow(EngineDisposedError);

    // The job running on the kept engine goes on.
    expect(engines[0]!.searching).toBe(true);
    engines[0]!.finish();
    await expect(running).resolves.toBe("e0");
    engines.slice(1).forEach((e) => e.finish());
    await Promise.all(others);
    await pool.stop();
    expect(engines[0]!.stopCalls).toBe(0);
  });

  it("dispose() disposes every engine and rejects the queued jobs", async () => {
    const { engines, pool } = setup(2);
    void pool.run((e) => e.search());
    void pool.run((e) => e.search());
    const queued = pool.run((e) => e.search());
    await tick();

    pool.dispose();
    expect(engines.every((e) => e.disposed)).toBe(true);
    await expect(queued).rejects.toBeInstanceOf(EngineDisposedError);
    await expect(pool.run((e) => e.search())).rejects.toBeInstanceOf(
      EngineDisposedError,
    );
  });
});
