import { describe, expect, it } from "vitest";
import type { ConnectEngine } from "./EngineClient.ts";
import {
  defaultThreads,
  EngineCancelledError,
  EngineClient,
  EngineDisposedError,
} from "./EngineClient.ts";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const BLACK_FEN = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

const UCI_OUTPUT = [
  "id name Stockfish 19 WASM Multithreaded",
  "id author the Stockfish developers (see AUTHORS file)",
  "option name Threads type spin default 1 min 1 max 32",
  "option name Hash type spin default 16 min 1 max 33554432",
  "option name Clear Hash type button",
  "option name MultiPV type spin default 1 min 1 max 256",
  "option name Skill Level type spin default 20 min 0 max 20",
  "option name UCI_ShowWDL type check default false",
  "uciok",
];

/** Fake engine: answers the handshake, searches are driven by the test. */
class FakeEngine {
  readonly commands: string[] = [];
  terminated = false;
  private onLine: (line: string) => void = () => undefined;
  private onError: (error: Error) => void = () => undefined;

  readonly connect: ConnectEngine = ({ onLine, onError }) => {
    this.onLine = onLine;
    this.onError = onError;
    return {
      send: (command) => {
        this.commands.push(command);
        if (command === "uci") {
          this.emit(...UCI_OUTPUT);
        } else if (command === "isready") {
          this.emit("readyok");
        }
      },
      terminate: () => {
        this.terminated = true;
      },
    };
  };

  /** Lines are delivered asynchronously, like worker messages. */
  emit(...lines: string[]): void {
    queueMicrotask(() => lines.forEach((line) => this.onLine(line)));
  }

  fail(message: string): void {
    this.onError(new Error(message));
  }

  goCount(): number {
    return this.commands.filter((command) => command.startsWith("go ")).length;
  }

  /** Waits until the client has sent its n-th `go`. */
  async waitForGo(n = 1): Promise<void> {
    for (let i = 0; i < 100 && this.goCount() < n; i++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(this.goCount()).toBeGreaterThanOrEqual(n);
  }
}

function setup(): { engine: FakeEngine; client: EngineClient } {
  const engine = new FakeEngine();
  return { engine, client: new EngineClient(engine.connect) };
}

describe("defaultThreads", () => {
  it("keeps one core free", () => {
    expect(defaultThreads(8)).toBe(7);
    expect(defaultThreads(1)).toBe(1);
    expect(defaultThreads(undefined)).toBe(1);
  });
});

describe("EngineClient.init", () => {
  it("runs the handshake and applies the default options", async () => {
    const { engine, client } = setup();
    await client.init();
    expect(engine.commands[0]).toBe("uci");
    expect(engine.commands).toContain("setoption name Hash value 256");
    expect(engine.commands).toContain("setoption name UCI_ShowWDL value false");
    expect(engine.commands.at(-1)).toBe("isready");
    expect(client.name).toBe("Stockfish 19 WASM Multithreaded");
    expect(client.getOption("Hash")).toBe("256");
    expect(client.getOption("threads")).toBe(
      String(Math.min(32, defaultThreads(navigator.hardwareConcurrency))),
    );
  });

  it("applies its own options over the default ones", async () => {
    const engine = new FakeEngine();
    const client = new EngineClient(engine.connect, { Threads: 2, Hash: 128 });
    await client.init();
    const options = engine.commands.filter((c) => c.startsWith("setoption"));
    // Each option is sent once: the default Hash is never allocated.
    expect(options).toEqual([
      "setoption name Threads value 2",
      "setoption name Hash value 128",
      "setoption name UCI_ShowWDL value false",
    ]);
    expect(client.getOption("Threads")).toBe("2");
  });

  it("is idempotent", async () => {
    const { engine, client } = setup();
    await Promise.all([client.init(), client.init()]);
    await client.init();
    expect(engine.commands.filter((command) => command === "uci")).toHaveLength(
      1,
    );
  });
});

describe("EngineClient.setOptions", () => {
  it("clamps spin values to the declared bounds", async () => {
    const { engine, client } = setup();
    await client.setOptions({ Threads: 64, "Skill Level": -3 });
    expect(engine.commands).toContain("setoption name Threads value 32");
    expect(engine.commands).toContain("setoption name Skill Level value 0");
    expect(client.getOption("Threads")).toBe("32");
    expect(engine.commands.at(-1)).toBe("isready");
  });

  it("rejects an unknown option", async () => {
    const { client } = setup();
    await expect(client.setOptions({ Contempt: 10 })).rejects.toThrow(
      "Unknown engine option",
    );
  });
});

describe("EngineClient.analyse", () => {
  it("collects the MultiPV lines and reports progress", async () => {
    const { engine, client } = setup();
    const progress: number[] = [];
    const promise = client.analyse(START_FEN, { depth: 2, multiPv: 2 }, (p) =>
      progress.push(p.nps ?? 0),
    );
    await engine.waitForGo();
    expect(engine.commands.slice(-3)).toEqual([
      "setoption name MultiPV value 2",
      `position fen ${START_FEN}`,
      "go depth 2",
    ]);
    engine.emit(
      "info depth 1 seldepth 2 multipv 1 score cp 30 nodes 242 nps 26888 hashfull 0 time 9 pv d2d4",
      "info depth 1 seldepth 2 multipv 2 score cp 25 nodes 242 nps 24200 hashfull 0 time 10 pv c2c4",
      "info depth 2 seldepth 4 multipv 1 score cp 37 nodes 748 nps 68000 hashfull 0 time 11 pv d2d4",
      "info depth 2 seldepth 3 multipv 2 score cp 29 nodes 748 nps 46750 hashfull 1 time 16 pv e2e4",
      "bestmove d2d4 ponder g8f6",
    );
    await expect(promise).resolves.toEqual({
      fen: START_FEN,
      depth: 2,
      lines: [
        {
          multipv: 1,
          depth: 2,
          score: { kind: "cp", value: 37 },
          pv: ["d2d4"],
        },
        {
          multipv: 2,
          depth: 2,
          score: { kind: "cp", value: 29 },
          pv: ["e2e4"],
        },
      ],
    });
    expect(progress).toEqual([26888, 24200, 68000, 46750]);
  });

  it("gives scores from White's point of view", async () => {
    const { engine, client } = setup();
    const promise = client.analyse(BLACK_FEN, { movetime: 100 });
    await engine.waitForGo();
    expect(engine.commands.at(-1)).toBe("go movetime 100");
    engine.emit(
      "info depth 3 seldepth 4 multipv 1 score cp -25 nodes 900 nps 90000 hashfull 0 time 10 pv c7c5",
      "bestmove c7c5",
    );
    const result = await promise;
    expect(result.lines[0]?.score).toEqual({ kind: "cp", value: 25 });
  });

  it("does not replace an exact line by a bounded one", async () => {
    const { engine, client } = setup();
    const promise = client.analyse(START_FEN, { movetime: 7000 });
    await engine.waitForGo();
    engine.emit(
      "info depth 28 seldepth 40 multipv 1 score cp 20 nodes 6000000 nps 900000 hashfull 900 time 6500 pv c2c3 d7d6 d2d4",
      "info depth 29 seldepth 41 multipv 1 score cp 17 lowerbound nodes 6489980 nps 927140 hashfull 987 time 7000 pv c2c3 d7d6",
      "bestmove c2c3 ponder d7d6",
    );
    const result = await promise;
    expect(result.depth).toBe(28);
    expect(result.lines[0]?.score).toEqual({ kind: "cp", value: 20 });
  });

  it("keeps a bounded line when no exact line is known", async () => {
    const { engine, client } = setup();
    const promise = client.analyse(START_FEN, { movetime: 7000 });
    await engine.waitForGo();
    engine.emit(
      "info depth 29 seldepth 41 multipv 1 score cp 17 lowerbound nodes 6489980 nps 927140 hashfull 987 time 7000 pv c2c3 d7d6",
      "bestmove c2c3 ponder d7d6",
    );
    expect((await promise).lines[0]?.score).toEqual({ kind: "cp", value: 17 });
  });

  it("returns no line for a checkmated position", async () => {
    const { engine, client } = setup();
    const fen =
      "r1bqkbnr/pppp1Qpp/2n5/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4";
    const promise = client.analyse(fen, { depth: 5 });
    await engine.waitForGo();
    engine.emit("info depth 0 score mate 0", "bestmove (none)");
    await expect(promise).resolves.toEqual({ fen, depth: 0, lines: [] });
  });

  it("restricts the search to the given moves", async () => {
    const { engine, client } = setup();
    const promise = client.analyse(START_FEN, {
      depth: 18,
      searchMoves: ["d2d4", "g1f3", "e7e8q"],
    });
    await engine.waitForGo();
    expect(engine.commands.slice(-2)).toEqual([
      `position fen ${START_FEN}`,
      "go depth 18 searchmoves d2d4 g1f3 e7e8q",
    ]);
    engine.emit(
      "info depth 18 seldepth 25 multipv 1 score cp 22 nodes 900 nps 90000 hashfull 0 time 10 pv d2d4 d7d5",
      "bestmove d2d4",
    );
    expect((await promise).lines).toEqual([
      {
        multipv: 1,
        depth: 18,
        score: { kind: "cp", value: 22 },
        pv: ["d2d4", "d7d5"],
      },
    ]);
  });

  it("restricts a timed search too", async () => {
    const { engine, client } = setup();
    void client.analyse(START_FEN, { movetime: 50, searchMoves: ["c2c4"] });
    await engine.waitForGo();
    expect(engine.commands.at(-1)).toBe("go movetime 50 searchmoves c2c4");
  });

  it("rejects an empty list of moves to search", async () => {
    const { engine, client } = setup();
    await expect(
      client.analyse(START_FEN, { depth: 18, searchMoves: [] }),
    ).rejects.toThrow("No move to search");
    expect(engine.goCount()).toBe(0);
  });

  it("does not resend MultiPV when unchanged", async () => {
    const { engine, client } = setup();
    const first = client.analyse(START_FEN, { depth: 1, multiPv: 2 });
    const second = client.analyse(START_FEN, { depth: 1, multiPv: 2 });
    await engine.waitForGo(1);
    engine.emit("bestmove e2e4");
    await first;
    await engine.waitForGo(2);
    engine.emit("bestmove e2e4");
    await second;
    expect(
      engine.commands.filter((c) => c.startsWith("setoption name MultiPV")),
    ).toHaveLength(1);
  });
});

describe("EngineClient queue", () => {
  it("runs one search at a time", async () => {
    const { engine, client } = setup();
    const first = client.bestMove(START_FEN, { depth: 10 });
    const second = client.bestMove(BLACK_FEN, { depth: 10 });
    await engine.waitForGo(1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(engine.goCount()).toBe(1);
    engine.emit("bestmove e2e4 ponder e7e5");
    await expect(first).resolves.toBe("e2e4");
    await engine.waitForGo(2);
    expect(engine.commands.at(-2)).toBe(`position fen ${BLACK_FEN}`);
    engine.emit("bestmove e7e5");
    await expect(second).resolves.toBe("e7e5");
  });

  it("preempts the running and the queued searches", async () => {
    const { engine, client } = setup();
    const running = client.analyse(START_FEN, { depth: 30 });
    const queued = client.analyse(START_FEN, { depth: 30 });
    await engine.waitForGo(1);
    const latest = client.bestMove(BLACK_FEN, { movetime: 50, preempt: true });
    expect(engine.commands.at(-1)).toBe("stop");
    await expect(queued).rejects.toBeInstanceOf(EngineCancelledError);
    expect(engine.goCount()).toBe(1);
    engine.emit("bestmove e2e4");
    await expect(running).rejects.toBeInstanceOf(EngineCancelledError);
    await engine.waitForGo(2);
    expect(engine.commands.slice(-2)).toEqual([
      `position fen ${BLACK_FEN}`,
      "go movetime 50",
    ]);
    engine.emit("bestmove c7c5");
    await expect(latest).resolves.toBe("c7c5");
  });

  it("keeps the queued searches without preempt", async () => {
    const { engine, client } = setup();
    const first = client.bestMove(START_FEN, { depth: 10 });
    await engine.waitForGo(1);
    const second = client.bestMove(START_FEN, { depth: 10 });
    expect(engine.commands).not.toContain("stop");
    engine.emit("bestmove d2d4");
    await expect(first).resolves.toBe("d2d4");
    await engine.waitForGo(2);
    engine.emit("bestmove e2e4");
    await expect(second).resolves.toBe("e2e4");
  });

  it("stop() resolves the running search with its partial result", async () => {
    const { engine, client } = setup();
    const promise = client.analyse(START_FEN, { depth: 40 });
    await engine.waitForGo();
    engine.emit(
      "info depth 12 seldepth 18 multipv 1 score cp 23 nodes 197102 nps 1895211 hashfull 52 time 104 pv e2e4 c7c5",
    );
    const stopped = client.stop();
    expect(engine.commands.at(-1)).toBe("stop");
    engine.emit("bestmove e2e4 ponder c7c5");
    await stopped;
    await expect(promise).resolves.toMatchObject({ depth: 12 });
  });

  it("bestMove rejects when there is no legal move", async () => {
    const { engine, client } = setup();
    const promise = client.bestMove("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", {
      depth: 5,
    });
    await engine.waitForGo();
    engine.emit("info depth 0 score cp 0", "bestmove (none)");
    await expect(promise).rejects.toThrow("No legal move");
  });
});

describe("EngineClient lifecycle", () => {
  it("dispose() rejects pending requests and terminates the worker", async () => {
    const { engine, client } = setup();
    const running = client.analyse(START_FEN, { depth: 30 });
    const queued = client.analyse(START_FEN, { depth: 30 });
    await engine.waitForGo();
    client.dispose();
    await expect(running).rejects.toBeInstanceOf(EngineDisposedError);
    await expect(queued).rejects.toBeInstanceOf(EngineDisposedError);
    await expect(
      client.analyse(START_FEN, { depth: 1 }),
    ).rejects.toBeInstanceOf(EngineDisposedError);
    expect(engine.commands.at(-1)).toBe("quit");
    expect(engine.terminated).toBe(true);
  });

  it("a worker error rejects the running and later requests", async () => {
    const { engine, client } = setup();
    const running = client.analyse(START_FEN, { depth: 30 });
    await engine.waitForGo();
    engine.fail("wasm load failed");
    await expect(running).rejects.toThrow("wasm load failed");
    await expect(client.analyse(START_FEN, { depth: 1 })).rejects.toThrow(
      "wasm load failed",
    );
  });

  it("instances are independent", async () => {
    const a = setup();
    const b = setup();
    await a.client.setOptions({ "Skill Level": 3 });
    await b.client.init();
    expect(a.client.getOption("Skill Level")).toBe("3");
    expect(b.client.getOption("Skill Level")).toBeUndefined();
    expect(b.engine.commands).not.toContain(
      "setoption name Skill Level value 3",
    );
  });
});
