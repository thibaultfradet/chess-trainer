// Typed UCI client over one engine instance (one Web Worker). Several
// instances are independent: the bot uses one limited engine and one at full
// strength, the game analysis a pool of engines (EnginePool.ts).
import type { EngineLine, PositionEval } from "../../domain/types.ts";
import type { ScoreBound, Turn, UciMessage, UciOption } from "./uciParser.ts";
import { parseUciLine } from "./uciParser.ts";

/** Transport to an engine: sends UCI commands, receives its output lines. */
export interface EngineConnection {
  send(command: string): void;
  terminate(): void;
}

export type ConnectEngine = (handlers: {
  onLine(line: string): void;
  onError(error: Error): void;
}) => EngineConnection;

export type EngineOptionValue = string | number | boolean;

/** Search limit: a fixed depth or a fixed time in milliseconds. */
export type SearchLimit = { depth: number } | { movetime: number };

export type SearchOptions = SearchLimit & {
  /** Number of lines (MultiPV). Defaults to 1. */
  multiPv?: number;
  /**
   * Moves the search is restricted to, UCI (`searchmoves`); every legal
   * move when absent. Must not be empty.
   */
  searchMoves?: readonly string[];
  /**
   * Cancels the running search (stop, then wait for its bestmove) and the
   * searches still waiting in the queue; their promises reject with
   * `EngineCancelledError`. Otherwise the search waits for its turn.
   */
  preempt?: boolean;
};

export interface AnalysisProgress {
  /** Lines known so far. */
  eval: PositionEval;
  nodes?: number;
  nps?: number;
  /** Search time in milliseconds. */
  time?: number;
  seldepth?: number;
}

export type ProgressListener = (progress: AnalysisProgress) => void;

/**
 * Rejection of a search cancelled by a preempting search, or of a job
 * dropped by a stopped engine pool.
 */
export class EngineCancelledError extends Error {
  constructor(message = "Search cancelled by a newer search") {
    super(message);
    this.name = "EngineCancelledError";
  }
}

/** Rejection of every pending request when the client is disposed. */
export class EngineDisposedError extends Error {
  constructor() {
    super("Engine disposed");
    this.name = "EngineDisposedError";
  }
}

/** Default number of threads: every logical core but one. */
export function defaultThreads(
  hardwareConcurrency: number | undefined,
): number {
  return Math.max(1, (hardwareConcurrency ?? 1) - 1);
}

/** Options applied by `init()`, before any user option. */
export function defaultEngineOptions(): Record<string, EngineOptionValue> {
  return {
    Threads: defaultThreads(globalThis.navigator?.hardwareConcurrency),
    Hash: 256,
    UCI_ShowWDL: false,
  };
}

/** `go` command of a search. */
function goCommand(options: SearchOptions): string {
  const limit =
    "depth" in options
      ? `go depth ${options.depth}`
      : `go movetime ${options.movetime}`;
  return options.searchMoves
    ? `${limit} searchmoves ${options.searchMoves.join(" ")}`
    : limit;
}

interface SearchResult {
  eval: PositionEval;
  bestMove: string | null;
  ponder: string | null;
}

interface Task {
  isSearch: boolean;
  run(): Promise<void>;
  reject(error: Error): void;
}

interface ActiveSearch {
  cancelled: boolean;
  done: Promise<void>;
}

/** Message consumer of the running task. */
interface Waiter {
  onMessage(message: UciMessage): void;
  fail(error: Error): void;
}

interface StoredLine {
  line: EngineLine;
  bound?: ScoreBound;
}

export class EngineClient {
  private readonly connect: ConnectEngine;
  private readonly startOptions: Record<string, EngineOptionValue>;
  private connection: EngineConnection | null = null;
  private initPromise: Promise<void> | null = null;
  private readonly queue: Task[] = [];
  private running: Task | null = null;
  private active: ActiveSearch | null = null;
  private waiter: Waiter | null = null;
  private turn: Turn = "w";
  private disposed = false;
  private failure: Error | null = null;
  private readonly declared = new Map<string, UciOption>();
  private readonly values = new Map<string, string>();
  private id: Record<string, string> = {};

  /**
   * `options` are applied by `init()` over the default ones: an engine
   * started with its own `Threads` or `Hash` never allocates the default
   * ones (the memory of a WebAssembly engine never shrinks).
   */
  constructor(
    connect: ConnectEngine,
    options: Record<string, EngineOptionValue> = {},
  ) {
    this.connect = connect;
    this.startOptions = options;
  }

  /** Engine name sent in `id name`, once initialized. */
  get name(): string | undefined {
    return this.id["name"];
  }

  /** Options declared by the engine, once initialized. */
  get declaredOptions(): UciOption[] {
    return [...this.declared.values()];
  }

  /**
   * Value of an option as the engine applied it: spin values are clamped to
   * the bounds declared by the engine, since it ignores out-of-range values.
   * Undefined for an option never set by this client.
   */
  getOption(name: string): string | undefined {
    const option = this.findOption(name);
    return option ? this.values.get(option.name) : undefined;
  }

  /**
   * Starts the engine: `uci`, default options, `isready`. Idempotent; the
   * other methods call it when needed.
   */
  init(): Promise<void> {
    this.initPromise ??= this.schedule(false, () => this.handshake());
    return this.initPromise;
  }

  /** Sets UCI options, by name (`Threads`, `Skill Level`…). */
  setOptions(options: Record<string, EngineOptionValue>): Promise<void> {
    void this.init().catch(() => undefined);
    return this.schedule(false, async () => {
      await this.initPromise;
      this.applyOptions(options);
      await this.sync();
    });
  }

  /** Analyses a position; resolves with its lines, best line first. */
  async analyse(
    fen: string,
    options: SearchOptions,
    onProgress?: ProgressListener,
  ): Promise<PositionEval> {
    return (await this.search(fen, options, onProgress)).eval;
  }

  /** Best move of a position, in UCI notation. */
  async bestMove(fen: string, options: SearchOptions): Promise<string> {
    const { bestMove } = await this.search(fen, options);
    if (bestMove === null) {
      throw new Error(`No legal move in ${fen}`);
    }
    return bestMove;
  }

  /**
   * Ends the running search now: its promise resolves with the result
   * reached so far. Resolves once the engine has answered.
   */
  async stop(): Promise<void> {
    const active = this.active;
    if (active) {
      this.send("stop");
      await active.done;
    }
  }

  /** Terminates the engine; pending requests reject with `EngineDisposedError`. */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    const error = new EngineDisposedError();
    for (const task of this.queue.splice(0)) {
      task.reject(error);
    }
    this.waiter?.fail(error);
    this.waiter = null;
    if (this.connection) {
      this.connection.send("quit");
      this.connection.terminate();
      this.connection = null;
    }
  }

  private search(
    fen: string,
    options: SearchOptions,
    onProgress?: ProgressListener,
  ): Promise<SearchResult> {
    if (options.searchMoves?.length === 0) {
      return Promise.reject(new Error("No move to search"));
    }
    if (options.preempt) {
      this.cancelSearches();
    }
    void this.init().catch(() => undefined);
    return this.schedule(true, async () => {
      await this.initPromise;
      const multiPv = options.multiPv ?? 1;
      if (this.getOption("MultiPV") !== String(multiPv)) {
        this.applyOptions({ MultiPV: multiPv });
      }
      return this.runSearch(fen, options, onProgress);
    });
  }

  private runSearch(
    fen: string,
    options: SearchOptions,
    onProgress?: ProgressListener,
  ): Promise<SearchResult> {
    const lines = new Map<number, StoredLine>();
    const snapshot = (): PositionEval => {
      const sorted = [...lines.values()]
        .map((stored) => stored.line)
        .sort((a, b) => a.multipv - b.multipv);
      return { fen, depth: sorted[0]?.depth ?? 0, lines: sorted };
    };

    let finish = (): void => undefined;
    const active: ActiveSearch = {
      cancelled: false,
      done: new Promise((resolve) => (finish = resolve)),
    };
    const result = new Promise<SearchResult>((resolve, reject) => {
      this.waiter = {
        onMessage: (message) => {
          if (message.type === "info") {
            const { info } = message;
            if (
              info.score === undefined ||
              info.depth === undefined ||
              info.pv.length === 0
            ) {
              return;
            }
            const previous = lines.get(info.multipv);
            // A bounded score (aspiration window failure) only replaces a
            // line that is bounded too: an exact score is more reliable.
            if (info.bound && previous && !previous.bound) {
              return;
            }
            lines.set(info.multipv, {
              line: {
                multipv: info.multipv,
                depth: info.depth,
                score: info.score,
                pv: info.pv,
              },
              bound: info.bound,
            });
            onProgress?.({
              eval: snapshot(),
              nodes: info.nodes,
              nps: info.nps,
              time: info.time,
              seldepth: info.seldepth,
            });
          } else if (message.type === "bestmove") {
            this.waiter = null;
            if (active.cancelled) {
              reject(new EngineCancelledError());
            } else {
              resolve({
                eval: snapshot(),
                bestMove: message.move,
                ponder: message.ponder,
              });
            }
          }
        },
        fail: reject,
      };
      this.turn = fen.split(/\s+/)[1] === "b" ? "b" : "w";
      this.active = active;
      this.send(`position fen ${fen}`);
      this.send(goCommand(options));
    });
    return result.finally(() => {
      this.active = null;
      finish();
    });
  }

  /** Cancels the running search and the queued ones. */
  private cancelSearches(): void {
    const error = new EngineCancelledError();
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const task = this.queue[i];
      if (task?.isSearch) {
        this.queue.splice(i, 1);
        task.reject(error);
      }
    }
    if (this.active && !this.active.cancelled) {
      this.active.cancelled = true;
      this.send("stop");
    }
  }

  private async handshake(): Promise<void> {
    this.connection = this.connect({
      onLine: (line) => this.handleLine(line),
      onError: (error) => this.handleError(error),
    });
    await this.request("uci", (message) => {
      if (message.type === "id") {
        this.id = { ...this.id, [message.field]: message.value };
      } else if (message.type === "option") {
        this.declared.set(message.option.name, message.option);
      }
      return message.type === "uciok";
    });
    this.applyOptions({ ...defaultEngineOptions(), ...this.startOptions });
    await this.sync();
  }

  /** `isready`, resolved on `readyok`. */
  private async sync(): Promise<void> {
    await this.request("isready", (message) => message.type === "readyok");
  }

  /** Sends a command and feeds the output to `isDone` until it returns true. */
  private request(
    command: string,
    isDone: (message: UciMessage) => boolean,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.waiter = {
        onMessage: (message) => {
          if (isDone(message)) {
            this.waiter = null;
            resolve();
          }
        },
        fail: reject,
      };
      this.send(command);
    });
  }

  private applyOptions(options: Record<string, EngineOptionValue>): void {
    for (const [name, raw] of Object.entries(options)) {
      const option = this.findOption(name);
      if (!option) {
        throw new Error(`Unknown engine option: ${name}`);
      }
      let value = String(raw);
      if (option.type === "spin") {
        const number = Math.round(Number(raw));
        if (!Number.isFinite(number)) {
          throw new Error(`Invalid value for ${option.name}: ${value}`);
        }
        value = String(
          Math.min(
            option.max ?? number,
            Math.max(option.min ?? number, number),
          ),
        );
      }
      if (option.type === "button") {
        this.send(`setoption name ${option.name}`);
      } else {
        this.send(`setoption name ${option.name} value ${value}`);
        this.values.set(option.name, value);
      }
    }
  }

  /** UCI option names are case-insensitive. */
  private findOption(name: string): UciOption | undefined {
    const lower = name.toLowerCase();
    for (const option of this.declared.values()) {
      if (option.name.toLowerCase() === lower) {
        return option;
      }
    }
    return undefined;
  }

  private schedule<T>(isSearch: boolean, body: () => Promise<T>): Promise<T> {
    if (this.disposed) {
      return Promise.reject(new EngineDisposedError());
    }
    return new Promise<T>((resolve, reject) => {
      this.queue.push({
        isSearch,
        run: () => body().then(resolve, reject),
        reject,
      });
      this.pump();
    });
  }

  private pump(): void {
    if (this.running || this.disposed) {
      return;
    }
    const task = this.queue.shift();
    if (!task) {
      return;
    }
    this.running = task;
    void task.run().finally(() => {
      this.running = null;
      this.pump();
    });
  }

  private send(command: string): void {
    if (this.failure) {
      throw this.failure;
    }
    if (this.disposed || !this.connection) {
      throw new EngineDisposedError();
    }
    this.connection.send(command);
  }

  private handleLine(line: string): void {
    this.waiter?.onMessage(parseUciLine(line, this.turn));
  }

  /** A worker error is fatal: the engine state is unknown. */
  private handleError(error: Error): void {
    this.failure = error;
    this.waiter?.fail(error);
    this.waiter = null;
  }
}
