// Static exchange evaluation (SEE), docs/ANALYSIS.md §4.
// Classic swap-list algorithm:
// https://www.chessprogramming.org/SEE_-_The_Swap_Algorithm
// The least valuable attacker captures first; x-rays are revealed by
// recomputing slider attacks once a piece has left the line. Pins are
// ignored, as in the classic algorithm. A pawn capturing onto the last rank
// promotes to a queen. Values in pawns (material.ts).
import type {
  Board,
  Color,
  NormalMove,
  Position,
  Role,
  Square,
  SquareSet,
} from "chessops";
import {
  bishopAttacks,
  kingAttacks,
  knightAttacks,
  opposite,
  pawnAttacks,
  rookAttacks,
  squareFile,
  squareRank,
} from "chessops";
import { castlingSide } from "chessops/chess";
import { PIECE_VALUES } from "./material.ts";

/** Exchange value of the king: capturing it ends the exchange. */
const KING_EXCHANGE_VALUE = 1000;

const ATTACKER_ORDER: readonly Role[] = [
  "pawn",
  "knight",
  "bishop",
  "rook",
  "queen",
  "king",
];

const exchangeValue = (role: Role): number =>
  role === "king" ? KING_EXCHANGE_VALUE : PIECE_VALUES[role];

const isLastRank = (square: Square): boolean => {
  const rank = squareRank(square);
  return rank === 0 || rank === 7;
};

/** Pieces of `color` attacking `square`, given `occupied` squares. */
export function attackersTo(
  board: Board,
  square: Square,
  color: Color,
  occupied: SquareSet,
): SquareSet {
  return knightAttacks(square)
    .intersect(board.knight)
    .union(kingAttacks(square).intersect(board.king))
    .union(bishopAttacks(square, occupied).intersect(board.bishopsAndQueens()))
    .union(rookAttacks(square, occupied).intersect(board.rooksAndQueens()))
    .union(pawnAttacks(opposite(color), square).intersect(board.pawn))
    .intersect(board[color])
    .intersect(occupied);
}

function leastValuableAttacker(
  board: Board,
  attackers: SquareSet,
): Square | undefined {
  for (const role of ATTACKER_ORDER) {
    const candidates = attackers.intersect(board[role]);
    if (candidates.nonEmpty()) {
      return candidates.first();
    }
  }
  return undefined;
}

/**
 * Resolves the exchange on `square` once a first capture has been played.
 * `firstGain` is what that capture won, `standing` the role now on the
 * square and `side` the color that may recapture next. Each side may stop
 * capturing whenever continuing would lose material. Returns the net gain
 * of the side that made the first capture.
 */
function resolveExchange(
  board: Board,
  square: Square,
  firstGain: number,
  standing: Role,
  side: Color,
  occupied: SquareSet,
): number {
  const gains = [firstGain];
  let onSquare = standing;
  let color = side;
  let occ = occupied;
  for (;;) {
    const from = leastValuableAttacker(
      board,
      attackersTo(board, square, color, occ),
    );
    if (from === undefined) {
      break;
    }
    const role = board.getRole(from)!;
    const promotes = role === "pawn" && isLastRank(square);
    const promotionGain = promotes ? PIECE_VALUES.queen - PIECE_VALUES.pawn : 0;
    gains.push(exchangeValue(onSquare) + promotionGain - gains.at(-1)!);
    if (onSquare === "king") {
      break;
    }
    onSquare = promotes ? "queen" : role;
    occ = occ.without(from);
    color = opposite(color);
  }
  for (let d = gains.length - 1; d > 0; d--) {
    gains[d - 1] = -Math.max(-gains[d - 1]!, gains[d]!);
  }
  // `+ 0` turns -0 into 0.
  return gains[0]! + 0;
}

/**
 * SEE of a legal move: net material won by the mover once the best exchange
 * on the destination square has been played (negative when losing).
 * Castling is never an exchange and gives 0.
 */
export function seeMove(pos: Position, move: NormalMove): number {
  const board = pos.board;
  const mover = board.get(move.from);
  if (!mover) {
    throw new Error("No piece on the origin square");
  }
  if (castlingSide(pos, move)) {
    return 0;
  }
  let occupied = board.occupied.without(move.from).with(move.to);
  const captured = board.get(move.to);
  let gain = captured ? PIECE_VALUES[captured.role] : 0;
  const enPassant =
    mover.role === "pawn" &&
    !captured &&
    squareFile(move.from) !== squareFile(move.to);
  if (enPassant) {
    gain = PIECE_VALUES.pawn;
    occupied = occupied.without(move.to + (mover.color === "white" ? -8 : 8));
  }
  let standing = mover.role;
  if (move.promotion) {
    gain += PIECE_VALUES[move.promotion] - PIECE_VALUES.pawn;
    standing = move.promotion;
  }
  return resolveExchange(
    board,
    move.to,
    gain,
    standing,
    opposite(mover.color),
    occupied,
  );
}

/**
 * Material that `attacker` wins by starting the best exchange on `square`,
 * least valuable attacker first; 0 if no capture pays off. 0 for an empty
 * square, a piece of `attacker` or a king.
 */
export function seeCapture(
  board: Board,
  square: Square,
  attacker: Color,
): number {
  const target = board.get(square);
  if (!target || target.color === attacker || target.role === "king") {
    return 0;
  }
  const from = leastValuableAttacker(
    board,
    attackersTo(board, square, attacker, board.occupied),
  );
  if (from === undefined) {
    return 0;
  }
  const role = board.getRole(from)!;
  const promotes = role === "pawn" && isLastRank(square);
  const gain =
    PIECE_VALUES[target.role] +
    (promotes ? PIECE_VALUES.queen - PIECE_VALUES.pawn : 0);
  const net = resolveExchange(
    board,
    square,
    gain,
    promotes ? "queen" : role,
    opposite(attacker),
    board.occupied.without(from),
  );
  return Math.max(0, net);
}
