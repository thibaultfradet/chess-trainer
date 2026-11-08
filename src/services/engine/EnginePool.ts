// Pool of engine instances searching in parallel (docs/ARCHITECTURE.md,
// « Moteur »): the jobs wait in one queue and each one runs on the first
// free engine, alone on it until it settles.
import { EngineCancelledError, EngineDisposedError } from "./EngineClient.ts";

/** The part of an engine client used by the pool. */
export interface PooledEngine {
  init(): Promise<void>;
  stop(): Promise<void>;
  dispose(): void;
}

/** Work done on one engine: one search or several in a row. */
export type EngineJob<E, T> = (engine: E) => Promise<T>;

interface QueuedJob<E> {
  start(engine: E): void;
  reject(error: Error): void;
}

export class EnginePool<E extends PooledEngine> {
  private readonly engines: readonly E[];
  private readonly free: E[];
  private readonly queue: QueuedJob<E>[] = [];
  private disposed = false;

  /**
   * Takes over the engines and starts them all at once, so that they load
   * in parallel. An engine that fails to start fails its jobs.
   */
  constructor(engines: readonly E[]) {
    if (engines.length === 0) {
      throw new Error("An engine pool needs at least one engine");
    }
    this.engines = [...engines];
    this.free = [...engines];
    for (const engine of engines) {
      void engine.init().catch(() => undefined);
    }
  }

  get size(): number {
    return this.engines.length;
  }

  /** Runs a job on the first free engine; jobs start in their call order. */
  run<T>(job: EngineJob<E, T>): Promise<T> {
    if (this.disposed) {
      return Promise.reject(new EngineDisposedError());
    }
    return new Promise<T>((resolve, reject) => {
      this.queue.push({
        start: (engine) => {
          void Promise.resolve()
            .then(() => job(engine))
            .then(resolve, reject)
            .finally(() => {
              if (!this.disposed) {
                this.free.push(engine);
                this.pump();
              }
            });
        },
        reject,
      });
      this.pump();
    });
  }

  /**
   * Stops every running search, which resolves with the result reached so
   * far, and drops the queued jobs: they reject with
   * `EngineCancelledError`. Resolves once every engine has answered.
   */
  async stop(): Promise<void> {
    if (this.disposed) {
      return;
    }
    const error = new EngineCancelledError("Job dropped by a stopped pool");
    for (const job of this.queue.splice(0)) {
      job.reject(error);
    }
    await Promise.all(
      this.engines.map((engine) => engine.stop().catch(() => undefined)),
    );
  }

  /**
   * Ends the pool but keeps its first engine, returned to the caller; the
   * other engines are disposed and the queued jobs reject with
   * `EngineDisposedError`. A job running on the kept engine goes on.
   */
  keepOne(): E {
    if (this.disposed) {
      throw new EngineDisposedError();
    }
    this.close();
    const [kept, ...others] = this.engines;
    for (const engine of others) {
      engine.dispose();
    }
    return kept!;
  }

  /**
   * Disposes every engine; the queued jobs reject with
   * `EngineDisposedError`.
   */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.close();
    for (const engine of this.engines) {
      engine.dispose();
    }
  }

  private close(): void {
    this.disposed = true;
    const error = new EngineDisposedError();
    for (const job of this.queue.splice(0)) {
      job.reject(error);
    }
  }

  private pump(): void {
    while (!this.disposed && this.free.length > 0 && this.queue.length > 0) {
      this.queue.shift()!.start(this.free.shift()!);
    }
  }
}
