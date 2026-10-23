import { describe, expect, it } from "vitest";
import { parseUciLine } from "./uciParser.ts";

// Unless stated otherwise, every line below was printed by the bundled build
// (Stockfish 19 WASM Multithreaded).

describe("parseUciLine: info", () => {
  it("parses a centipawn line", () => {
    const line =
      "info depth 14 seldepth 29 multipv 1 score cp 22 nodes 412155 nps 2341789 hashfull 115 time 176 pv d2d4 g8f6 g1f3 e7e6 c2c4 d7d5 b1c3 c7c5 c1g5 c5d4 f3d4 f8e7 c4d5 f6d5";
    expect(parseUciLine(line, "w")).toEqual({
      type: "info",
      info: {
        depth: 14,
        seldepth: 29,
        multipv: 1,
        score: { kind: "cp", value: 22 },
        nodes: 412155,
        nps: 2341789,
        hashfull: 115,
        time: 176,
        pv: "d2d4 g8f6 g1f3 e7e6 c2c4 d7d5 b1c3 c7c5 c1g5 c5d4 f3d4 f8e7 c4d5 f6d5".split(
          " ",
        ),
      },
    });
  });

  it("converts a score to White's point of view when Black is to move", () => {
    // 6k1/5ppp/8/8/8/8/5PPP/R5K1 b - - 0 1: Black is lost.
    const line =
      "info depth 10 seldepth 11 multipv 1 score cp -693 nodes 16620 nps 874736 hashfull 4 time 19 pv f7f6 g1h1 g8f8 f2f3 f8g8 a1a8 g8f7 a8a7 f7g8";
    const message = parseUciLine(line, "b");
    expect(message.type === "info" && message.info.score).toEqual({
      kind: "cp",
      value: 693,
    });
  });

  it("does not produce a negative zero", () => {
    const message = parseUciLine(
      "info depth 1 seldepth 1 multipv 1 score cp 0 nodes 20 nps 10000 hashfull 0 time 2 pv e7e5",
      "b",
    );
    expect(
      message.type === "info" && Object.is(message.info.score?.value, 0),
    ).toBe(true);
  });

  it("parses a positive mate for the side to move", () => {
    const message = parseUciLine(
      "info depth 10 seldepth 2 multipv 1 score mate 1 nodes 11350 nps 2837500 hashfull 0 time 4 pv a1a8",
      "w",
    );
    expect(message.type === "info" && message.info.score).toEqual({
      kind: "mate",
      value: 1,
    });
  });

  it("parses a negative mate: Black to move is mated, so White mates", () => {
    // k7/8/1K6/8/8/8/8/7R b - - 0 1
    const message = parseUciLine(
      "info depth 6 seldepth 3 multipv 1 score mate -1 nodes 2468 nps 224363 hashfull 0 time 11 pv a8b8 h1h8",
      "b",
    );
    expect(message.type === "info" && message.info).toMatchObject({
      score: { kind: "mate", value: 1 },
      pv: ["a8b8", "h1h8"],
    });
  });

  it("keeps a negative mate negative when White is to move", () => {
    const message = parseUciLine(
      "info depth 6 seldepth 3 multipv 1 score mate -1 nodes 2468 nps 224363 hashfull 0 time 11 pv a8b8 h1h8",
      "w",
    );
    expect(message.type === "info" && message.info.score).toEqual({
      kind: "mate",
      value: -1,
    });
  });

  it("gives no score for a checkmated position (mate 0)", () => {
    // r1bqkbnr/pppp1Qpp/2n5/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4
    expect(parseUciLine("info depth 0 score mate 0", "b")).toEqual({
      type: "info",
      info: { depth: 0, multipv: 1, pv: [] },
    });
  });

  it("parses a lowerbound score", () => {
    const line =
      "info depth 29 seldepth 41 multipv 1 score cp 17 lowerbound nodes 6489980 nps 927140 hashfull 987 time 7000 pv c2c3 d7d6";
    expect(parseUciLine(line, "w")).toEqual({
      type: "info",
      info: {
        depth: 29,
        seldepth: 41,
        multipv: 1,
        score: { kind: "cp", value: 17 },
        bound: "lower",
        nodes: 6489980,
        nps: 927140,
        hashfull: 987,
        time: 7000,
        pv: ["c2c3", "d7d6"],
      },
    });
  });

  it("parses an upperbound score", () => {
    const line =
      "info depth 26 seldepth 46 multipv 1 score cp 28 upperbound nodes 37348100 nps 3112341 hashfull 867 time 12000 pv g2g4 d7c5";
    const message = parseUciLine(line, "w");
    expect(message.type === "info" && message.info).toMatchObject({
      score: { kind: "cp", value: 28 },
      bound: "upper",
      nodes: 37348100,
      pv: ["g2g4", "d7c5"],
    });
  });

  it("swaps the bound when Black is to move", () => {
    const lower = parseUciLine(
      "info depth 28 seldepth 47 multipv 1 score cp 36 lowerbound nodes 6193579 nps 884670 hashfull 894 time 7001 pv b2b4 c5b6",
      "b",
    );
    expect(lower.type === "info" && lower.info).toMatchObject({
      score: { kind: "cp", value: -36 },
      bound: "upper",
    });
    const upper = parseUciLine(
      "info depth 29 seldepth 51 multipv 1 score cp 8 upperbound nodes 8998724 nps 1285532 hashfull 944 time 7000 pv b2b4 c5b6",
      "b",
    );
    expect(upper.type === "info" && upper.info).toMatchObject({
      score: { kind: "cp", value: -8 },
      bound: "lower",
    });
  });

  it("parses the two lines of a MultiPV 2 search", () => {
    const first = parseUciLine(
      "info depth 13 seldepth 18 multipv 1 score cp 22 nodes 244337 nps 2053252 hashfull 68 time 119 pv d2d4 g8f6 c2c4 e7e6 g1f3 b7b6 a2a3 f8e7 b1c3 c8b7 d4d5",
      "w",
    );
    const second = parseUciLine(
      "info depth 13 seldepth 25 multipv 2 score cp 20 nodes 244337 nps 2053252 hashfull 68 time 119 pv e2e4 c7c5 g1f3 b8c6 b1c3 g7g6 d2d4 c5d4 f3d4 f8g7 c1e3 g8f6",
      "w",
    );
    expect(first.type === "info" && first.info).toMatchObject({
      multipv: 1,
      depth: 13,
      score: { kind: "cp", value: 22 },
      pv: [
        "d2d4",
        "g8f6",
        "c2c4",
        "e7e6",
        "g1f3",
        "b7b6",
        "a2a3",
        "f8e7",
        "b1c3",
        "c8b7",
        "d4d5",
      ],
    });
    expect(second.type === "info" && second.info).toMatchObject({
      multipv: 2,
      depth: 13,
      score: { kind: "cp", value: 20 },
      pv: [
        "e2e4",
        "c7c5",
        "g1f3",
        "b8c6",
        "b1c3",
        "g7g6",
        "d2d4",
        "c5d4",
        "f3d4",
        "f8g7",
        "c1e3",
        "g8f6",
      ],
    });
  });

  it("parses a long principal variation", () => {
    const pv =
      "e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 f1e1 e4d6 f3e5 f8e7 b5f1 c6e5 e1e5 e8g8 d2d4 e7f6 e5e1 f8e8 b1c3 e8e1 d1e1 f6d4 c3d5 b7b5 e1d1 d6f5 d1d3 d7d6 c2c3 d4e5";
    const message = parseUciLine(
      `info depth 23 seldepth 42 multipv 1 score cp -28 nodes 5702383 nps 3212610 hashfull 228 time 1775 pv ${pv}`,
      "b",
    );
    expect(message.type === "info" && message.info).toMatchObject({
      depth: 23,
      score: { kind: "cp", value: 28 },
      pv: pv.split(" "),
    });
    expect(message.type === "info" && message.info.pv).toHaveLength(31);
  });

  it("parses an info line without score nor pv", () => {
    expect(
      parseUciLine("info depth 5 currmove e2e4 currmovenumber 1", "w"),
    ).toEqual({
      type: "info",
      info: { depth: 5, multipv: 1, pv: [] },
    });
  });

  it("skips the wdl field", () => {
    // Built by hand: UCI_ShowWDL is disabled by the client.
    const message = parseUciLine(
      "info depth 10 seldepth 15 multipv 1 score cp 34 wdl 61 916 23 nodes 80842 nps 1283206 hashfull 19 time 63 pv e2e4 c7c5",
      "w",
    );
    expect(message.type === "info" && message.info).toMatchObject({
      score: { kind: "cp", value: 34 },
      nodes: 80842,
      pv: ["e2e4", "c7c5"],
    });
  });

  it("parses an info string", () => {
    expect(
      parseUciLine(
        "info string Network replica 1: Local memory. Shared memory not supported by the OS. Local allocation fallback.",
        "w",
      ),
    ).toEqual({
      type: "infoString",
      text: "Network replica 1: Local memory. Shared memory not supported by the OS. Local allocation fallback.",
    });
  });
});

describe("parseUciLine: bestmove", () => {
  it("parses a best move with ponder", () => {
    expect(parseUciLine("bestmove d2d4 ponder g8f6", "w")).toEqual({
      type: "bestmove",
      move: "d2d4",
      ponder: "g8f6",
    });
  });

  it("parses a best move without ponder", () => {
    expect(parseUciLine("bestmove a1a8", "w")).toEqual({
      type: "bestmove",
      move: "a1a8",
      ponder: null,
    });
  });

  it("parses the absence of legal move", () => {
    expect(parseUciLine("bestmove (none)", "b")).toEqual({
      type: "bestmove",
      move: null,
      ponder: null,
    });
  });
});

describe("parseUciLine: handshake", () => {
  it("parses id lines", () => {
    expect(
      parseUciLine("id name Stockfish 19 WASM Multithreaded", "w"),
    ).toEqual({
      type: "id",
      field: "name",
      value: "Stockfish 19 WASM Multithreaded",
    });
  });

  it("parses a spin option", () => {
    expect(
      parseUciLine("option name Threads type spin default 1 min 1 max 32", "w"),
    ).toEqual({
      type: "option",
      option: { name: "Threads", type: "spin", default: "1", min: 1, max: 32 },
    });
  });

  it("parses an option whose name contains spaces", () => {
    expect(parseUciLine("option name Clear Hash type button", "w")).toEqual({
      type: "option",
      option: { name: "Clear Hash", type: "button" },
    });
  });

  it("parses check and string options", () => {
    expect(
      parseUciLine("option name UCI_ShowWDL type check default false", "w"),
    ).toEqual({
      type: "option",
      option: { name: "UCI_ShowWDL", type: "check", default: "false" },
    });
    expect(
      parseUciLine(
        "option name EvalFile type string default nn-1a298aa575a0.nnue",
        "w",
      ),
    ).toEqual({
      type: "option",
      option: {
        name: "EvalFile",
        type: "string",
        default: "nn-1a298aa575a0.nnue",
      },
    });
  });

  it("parses an empty string default", () => {
    // Built by hand: format of native Stockfish builds, absent from this one.
    expect(
      parseUciLine(
        "option name Debug Log File type string default <empty>",
        "w",
      ),
    ).toEqual({
      type: "option",
      option: { name: "Debug Log File", type: "string", default: "" },
    });
  });

  it("parses uciok and readyok", () => {
    expect(parseUciLine("uciok", "w")).toEqual({ type: "uciok" });
    expect(parseUciLine("readyok", "w")).toEqual({ type: "readyok" });
  });

  it("keeps unknown lines", () => {
    expect(
      parseUciLine(
        "Stockfish 19 WASM Multithreaded by the Stockfish developers (see AUTHORS file)",
        "w",
      ),
    ).toEqual({
      type: "unknown",
      line: "Stockfish 19 WASM Multithreaded by the Stockfish developers (see AUTHORS file)",
    });
  });
});
