import { describe, expect, it } from "vitest";
import type { GameRecord } from "../../services/db/schema.ts";
import type { SourcedImportError } from "../../services/import/importGames.ts";
import {
  accuracyLabel,
  apiEndText,
  apiProgressText,
  errorText,
  formatDate,
  formatDateTime,
  formatTimeClass,
  opponentLabel,
  rateLimitText,
  resultBadge,
  summaryText,
} from "./gameFormat.ts";

function game(overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    id: "pgn:a",
    platform: "pgn",
    white: "Alice",
    black: "Bruno",
    whiteElo: 1520,
    blackElo: 1480,
    result: "1-0",
    playedAt: null,
    timeControl: null,
    timeClass: null,
    userColor: "white",
    pgn: "",
    ...overrides,
  };
}

describe("games list formatting", () => {
  it("formats the date", () => {
    expect(formatDate(Date.UTC(2024, 2, 15, 12))).toBe("15/03/2024");
    expect(formatDate(null)).toBe("—");
  });

  it("formats the time class", () => {
    expect(formatTimeClass(game({ timeClass: "rapid" }))).toBe("Rapide");
    expect(formatTimeClass(game())).toBe("—");
  });

  it("labels the opponent with their Elo", () => {
    expect(opponentLabel(game())).toBe("Bruno (1480)");
    expect(opponentLabel(game({ userColor: "black", whiteElo: null }))).toBe(
      "Alice",
    );
    expect(opponentLabel(game({ userColor: null }))).toBe(
      "Alice (1520) – Bruno (1480)",
    );
  });

  it("gives the result from the user's point of view", () => {
    const outcome = (overrides: Partial<GameRecord>) =>
      resultBadge(game(overrides));
    expect(outcome({})).toEqual({ kind: "outcome", outcome: "win" });
    expect(outcome({ userColor: "black" })).toEqual({
      kind: "outcome",
      outcome: "loss",
    });
    expect(outcome({ result: "0-1", userColor: "black" })).toEqual({
      kind: "outcome",
      outcome: "win",
    });
    expect(outcome({ result: "1/2-1/2" })).toEqual({
      kind: "outcome",
      outcome: "draw",
    });
    expect(outcome({ userColor: null, result: "1/2-1/2" })).toEqual({
      kind: "score",
      score: "½-½",
    });
    expect(outcome({ userColor: null })).toEqual({
      kind: "score",
      score: "1-0",
    });
    expect(outcome({ result: "*" })).toBeNull();
  });
});

describe("import summary", () => {
  const error = (
    overrides: Partial<SourcedImportError> = {},
  ): SourcedImportError => ({
    index: 2,
    white: "Carla",
    black: "alice",
    reason: { kind: "noMoves" },
    fileName: null,
    ...overrides,
  });

  it("agrees in number and omits zero duplicates and errors", () => {
    expect(summaryText({ added: 12, duplicates: 3, errors: [error()] })).toBe(
      "12 parties importées, 3 doublons ignorés, 1 erreur",
    );
    expect(summaryText({ added: 0, duplicates: 0, errors: [] })).toBe(
      "0 partie importée",
    );
    expect(
      summaryText({ added: 1, duplicates: 1, errors: [error(), error()] }),
    ).toBe("1 partie importée, 1 doublon ignoré, 2 erreurs");
  });

  it("describes each error", () => {
    expect(
      errorText(
        error({
          reason: {
            kind: "illegalMove",
            ply: 3,
            moveNumber: 2,
            color: "black",
            san: "Qh5",
          },
        }),
      ),
    ).toBe("Partie 2 (Carla – alice) : coup 2… Qh5 illégal");
    expect(
      errorText(
        error({
          reason: {
            kind: "illegalMove",
            ply: 0,
            moveNumber: 1,
            color: "white",
            san: "Ke2",
          },
        }),
      ),
    ).toBe("Partie 2 (Carla – alice) : coup 1. Ke2 illégal");
    expect(errorText(error({ reason: { kind: "syntax" } }))).toBe(
      "Partie 2 (Carla – alice) : PGN illisible",
    );
    expect(errorText(error({ reason: { kind: "invalidPosition" } }))).toBe(
      "Partie 2 (Carla – alice) : position de départ (FEN) invalide",
    );
    expect(
      errorText(
        error({ reason: { kind: "unsupportedVariant", variant: "Chess960" } }),
      ),
    ).toBe(
      "Partie 2 (Carla – alice) : variante non prise en charge (Chess960)",
    );
    expect(errorText(error({ fileName: "mars.pgn" }))).toBe(
      "Partie 2 de mars.pgn (Carla – alice) : aucun coup",
    );
  });
});

describe("api import texts", () => {
  it("formats the last synchronisation time", () => {
    expect(formatDateTime(new Date(2026, 9, 24, 15, 40).getTime())).toBe(
      "24/10/2026 15:40",
    );
  });

  it("describes the progress", () => {
    expect(apiProgressText("chesscom", null)).toBe(
      "Chess.com : recherche des archives…",
    );
    expect(
      apiProgressText("chesscom", {
        platform: "chesscom",
        archive: 3,
        archives: 12,
      }),
    ).toBe("Chess.com : archive 3 / 12");
    expect(apiProgressText("lichess", null)).toBe("Lichess : 0 partie reçue");
    expect(
      apiProgressText("lichess", { platform: "lichess", received: 148 }),
    ).toBe("Lichess : 148 parties reçues");
    expect(rateLimitText("lichess")).toBe(
      "Lichess limite les requêtes : nouvel essai dans 60 s…",
    );
  });

  it("describes the end of an import", () => {
    expect(apiEndText("chesscom", { kind: "done" })).toBeNull();
    expect(apiEndText("lichess", { kind: "cancelled" })).toBe("Import annulé.");
    const failed = (
      error: "userNotFound" | "rateLimited" | "http" | "network",
    ) => apiEndText("chesscom", { kind: "failed", error });
    expect(failed("userNotFound")).toBe("Pseudo introuvable sur Chess.com.");
    expect(failed("rateLimited")).toBe(
      "Chess.com limite toujours les requêtes : réessaie plus tard.",
    );
    expect(failed("http")).toBe(
      "Chess.com ne répond pas correctement : réessaie plus tard.",
    );
    expect(failed("network")).toBe("Erreur réseau : vérifie ta connexion.");
  });
});

describe("accuracyLabel", () => {
  const accuracies = { white: 87.4, black: null };

  it("gives the accuracy of the user", () => {
    expect(accuracyLabel(game({ userColor: "white" }), accuracies)).toBe(
      "87,4",
    );
    expect(accuracyLabel(game({ userColor: "black" }), accuracies)).toBe("—");
  });

  it("gives both accuracies when the user color is unknown", () => {
    expect(accuracyLabel(game({ userColor: null }), accuracies)).toBe(
      "87,4 – —",
    );
  });
});
