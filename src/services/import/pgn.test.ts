import { describe, expect, it } from "vitest";
import {
  readMainline,
  importPgn,
  parseElo,
  parseGame,
  parsePgnDate,
  parseResult,
  pgnGameId,
  platformOf,
  splitPgn,
  parsePgnTime,
  playedAtOf,
  timeClassOf,
} from "./pgn.ts";

const GAME_1 = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2024.03.15"]
[White "Alice"]
[Black "Bruno"]
[Result "1-0"]
[WhiteElo "1520"]
[BlackElo "1480"]
[TimeControl "180+2"]

1. e4 {[%clk 0:03:00]} e5 2. Bc4 Nc6 3. Qh5 Nf6?? 4. Qxf7# 1-0`;

const GAME_2 = `[Event "Rated Blitz game"]
[Site "https://lichess.org/abcdEFGH"]
[Date "2024.03.16"]
[White "Carla"]
[Black "alice"]
[Result "0-1"]
[WhiteElo "1600"]
[BlackElo "?"]
[TimeControl "300+0"]

1. f3 e5 2. g4 Qh4# 0-1`;

const GAME_3 = `[Event "Club"]
[Site "Paris"]
[Date "2023.??.??"]
[White "Denis"]
[Black "Emma"]
[Result "1/2-1/2"]

1. d4 d5 2. c4 (2. Nf3 Nf6) e6 $1 { A comment
spanning two lines } 3. Nc3 Nf6 1/2-1/2`;

const THREE_GAMES = [GAME_1, GAME_2, GAME_3].join("\n\n");

describe("splitPgn", () => {
  it("splits games separated by blank lines", () => {
    expect(splitPgn(THREE_GAMES)).toEqual([GAME_1, GAME_2, GAME_3]);
  });

  it("splits games without blank line between them", () => {
    const text = `${GAME_1}\n${GAME_2}`;
    expect(splitPgn(text)).toEqual([GAME_1, GAME_2]);
  });

  it("handles CRLF line endings, a BOM and surrounding blank lines", () => {
    const text = `\uFEFF\r\n\r\n${[GAME_1, GAME_2].join("\n\n").replace(/\n/g, "\r\n")}\r\n\r\n`;
    expect(splitPgn(text)).toEqual([GAME_1, GAME_2]);
  });

  it("does not split on blank lines or brackets inside a comment", () => {
    const game = `[White "A"]
[Black "B"]

1. e4 { a comment

[Event "not a header"] } e5 1-0`;
    expect(splitPgn(game)).toEqual([game]);
  });

  it("returns no game for an empty text", () => {
    expect(splitPgn(" \n\n ")).toEqual([]);
  });
});

describe("timeClassOf", () => {
  it.each([
    ["60+0", "bullet"],
    ["120+1", "bullet"],
    ["180", "blitz"],
    ["180+2", "blitz"],
    ["300+0", "blitz"],
    ["480+3", "rapid"],
    ["600", "rapid"],
    ["900+10", "rapid"],
    ["1800", "classical"],
    ["1500+10", "classical"],
    ["-", "correspondence"],
    ["1/86400", "correspondence"],
  ])("%s is %s", (timeControl, expected) => {
    expect(timeClassOf(timeControl)).toBe(expected);
  });

  it.each([undefined, "", "?", "abc", "5+"])(
    "%s has no time class",
    (timeControl) => {
      expect(timeClassOf(timeControl)).toBeNull();
    },
  );
});

describe("header helpers", () => {
  it("deduces the platform from the Site header", () => {
    expect(platformOf("Chess.com")).toBe("chesscom");
    expect(platformOf("https://www.chess.com/game/live/123")).toBe("chesscom");
    expect(platformOf("https://lichess.org/abcd")).toBe("lichess");
    expect(platformOf("Paris FRA")).toBe("pgn");
    expect(platformOf(undefined)).toBe("pgn");
  });

  it("parses Elo values", () => {
    expect(parseElo("1520")).toBe(1520);
    expect(parseElo(" 2100 ")).toBe(2100);
    expect(parseElo("?")).toBeNull();
    expect(parseElo("0")).toBeNull();
    expect(parseElo(undefined)).toBeNull();
  });

  it("parses results", () => {
    expect(parseResult("1-0")).toBe("1-0");
    expect(parseResult("0-1")).toBe("0-1");
    expect(parseResult("1/2-1/2")).toBe("1/2-1/2");
    expect(parseResult("*")).toBe("*");
    expect(parseResult("?")).toBe("*");
    expect(parseResult(undefined)).toBe("*");
  });

  it("parses complete dates only", () => {
    expect(parsePgnDate("2024.03.15")).toBe(Date.UTC(2024, 2, 15));
    expect(parsePgnDate("2024-03-15")).toBe(Date.UTC(2024, 2, 15));
    expect(parsePgnDate("2024.??.??")).toBeNull();
    expect(parsePgnDate("????.??.??")).toBeNull();
    expect(parsePgnDate("2024.02.30")).toBeNull();
    expect(parsePgnDate(undefined)).toBeNull();
  });

  it("parses times", () => {
    expect(parsePgnTime("00:00:00")).toBe(0);
    expect(parsePgnTime("14:05:09")).toBe(((14 * 60 + 5) * 60 + 9) * 1000);
    expect(parsePgnTime("24:00:00")).toBeNull();
    expect(parsePgnTime("??:??:??")).toBeNull();
    expect(parsePgnTime(undefined)).toBeNull();
  });

  it("prefers UTCDate and UTCTime to Date", () => {
    const headers = (entries: Record<string, string>) =>
      new Map(Object.entries(entries));
    expect(
      playedAtOf(
        headers({
          Date: "2024.03.15",
          UTCDate: "2024.03.14",
          UTCTime: "23:30:00",
        }),
      ),
    ).toBe(Date.UTC(2024, 2, 14, 23, 30, 0));
    expect(playedAtOf(headers({ UTCDate: "2024.03.14" }))).toBe(
      Date.UTC(2024, 2, 14),
    );
    expect(
      playedAtOf(headers({ Date: "2024.03.15", UTCDate: "????.??.??" })),
    ).toBe(Date.UTC(2024, 2, 15));
    expect(playedAtOf(headers({}))).toBeNull();
  });
});

describe("pgnGameId", () => {
  const input = {
    sanMoves: ["e4", "e5"],
    white: "Alice",
    black: "Bruno",
    date: "2024.03.15",
    result: "1-0",
  };

  it("is deterministic and prefixed", async () => {
    const id = await pgnGameId(input);
    expect(id).toMatch(/^pgn:[0-9a-f]{64}$/);
    expect(await pgnGameId({ ...input })).toBe(id);
  });

  it("depends on the moves and on each identifying header", async () => {
    const id = await pgnGameId(input);
    const variants = [
      { ...input, sanMoves: ["e4", "e6"] },
      { ...input, white: "Alicia" },
      { ...input, black: "Brune" },
      { ...input, date: "2024.03.16" },
      { ...input, result: "0-1" },
    ];
    for (const variant of variants) {
      expect(await pgnGameId(variant)).not.toBe(id);
    }
  });
});

describe("importPgn", () => {
  it("imports every game with its metadata", async () => {
    const { games, errors } = await importPgn(THREE_GAMES, ["alice"]);
    expect(errors).toEqual([]);
    expect(games).toHaveLength(3);
    expect(games[0]).toMatchObject({
      platform: "chesscom",
      white: "Alice",
      black: "Bruno",
      whiteElo: 1520,
      blackElo: 1480,
      result: "1-0",
      playedAt: Date.UTC(2024, 2, 15),
      timeControl: "180+2",
      timeClass: "blitz",
      userColor: "white",
      pgn: GAME_1,
    });
    expect(games[1]).toMatchObject({
      platform: "lichess",
      blackElo: null,
      result: "0-1",
      timeClass: "blitz",
      userColor: "black",
    });
    expect(games[2]).toMatchObject({
      platform: "pgn",
      playedAt: null,
      timeControl: null,
      timeClass: null,
      userColor: null,
      result: "1/2-1/2",
    });
  });

  it("gives the same id to the same game whatever its formatting", async () => {
    const [first] = (await importPgn(GAME_1, [])).games;
    const reformatted = GAME_1.replace(
      "1. e4 {[%clk 0:03:00]} e5 2. Bc4 Nc6 3. Qh5 Nf6?? 4. Qxf7# 1-0",
      "1.e4 e5\n2.Bc4 (2. Nf3) Nc6 3.Qh5 Ng8f6 4.Qxf7+ 1-0",
    );
    const [second] = (await importPgn(reformatted, ["alice"])).games;
    expect(first?.id).toMatch(/^pgn:/);
    expect(second?.id).toBe(first?.id);
  });

  it("collects errors without blocking the other games", async () => {
    const illegal = GAME_2.replace("Qh4#", "Qh5");
    const noMoves = `[White "X"]\n[Black "Y"]\n[Result "*"]\n\n*`;
    const badFen = `[White "F"]\n[Black "G"]\n[FEN "not a fen"]\n[SetUp "1"]\n\n1. e4 *`;
    const variant = `[White "H"]\n[Black "I"]\n[Variant "Crazyhouse"]\n\n1. e4 *`;
    const chess960 = `[White "L"]\n[Black "M"]\n[Variant "Chess960"]\n[SetUp "1"]\n[FEN "bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf - 2 9"]\n\n9. g3 *`;
    const text = [
      GAME_1,
      illegal,
      noMoves,
      badFen,
      variant,
      chess960,
      GAME_3,
    ].join("\n\n");

    const { games, errors } = await importPgn(text, []);
    expect(games.map((g) => g.white)).toEqual(["Alice", "Denis"]);
    expect(errors).toEqual([
      {
        index: 2,
        white: "Carla",
        black: "alice",
        reason: {
          kind: "illegalMove",
          ply: 3,
          moveNumber: 2,
          color: "black",
          san: "Qh5",
        },
      },
      { index: 3, white: "X", black: "Y", reason: { kind: "noMoves" } },
      { index: 4, white: "F", black: "G", reason: { kind: "invalidPosition" } },
      {
        index: 5,
        white: "H",
        black: "I",
        reason: { kind: "unsupportedVariant", variant: "Crazyhouse" },
      },
      {
        index: 6,
        white: "L",
        black: "M",
        reason: { kind: "unsupportedVariant", variant: "Chess960" },
      },
    ]);
  });

  it("imports a game starting from a FEN position", async () => {
    const fromFen = `[White "J"]\n[Black "K"]\n[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kd7 *`;
    const { games, errors } = await importPgn(fromFen, []);
    expect(errors).toEqual([]);
    expect(games).toHaveLength(1);
  });
});

describe("parseGame", () => {
  it("uses the imposed platform and id", async () => {
    const parsed = await parseGame(GAME_3, ["emma"], {
      platform: "lichess",
      id: "lichess:abcdEFGH",
    });
    expect(parsed).toMatchObject({
      ok: true,
      game: { id: "lichess:abcdEFGH", platform: "lichess", userColor: "black" },
    });
  });

  it("reports an invalid game and ignores an empty text", async () => {
    const parsed = await parseGame(
      `[White "X"]\n[Black "Y"]\n\n1. e4 e4 *`,
      [],
    );
    expect(parsed).toMatchObject({
      ok: false,
      white: "X",
      black: "Y",
      reason: { kind: "illegalMove", ply: 1 },
    });
    expect(await parseGame("  ", [])).toBeNull();
  });
});

describe("readMainline", () => {
  it("reads the mainline in standard UCI and SAN", () => {
    const pgn = `[White "Alice"]
[Black "Bruno"]

1. e4 {comment} e5 (1... c5) 2. Nf3 Nc6 3. Bc4 Nf6 4. O-O 1-0`;
    expect(readMainline(pgn)).toEqual({
      initialFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "e1g1"],
      sanMoves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "O-O"],
    });
  });

  it("starts from the FEN header", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const pgn = `[SetUp "1"]
[FEN "${fen}"]

1. e4 Kd7 *`;
    expect(readMainline(pgn)).toMatchObject({
      initialFen: fen,
      moves: ["e2e4", "e8d7"],
    });
  });

  it("throws on an unreadable game", () => {
    expect(() => readMainline("1. e4 e4 *")).toThrow();
  });
});
