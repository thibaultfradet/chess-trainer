// Puzzle rating of the user (docs/PUZZLES.md §2): Glicko-2, as on lichess
// (M. Glickman, "Example of the Glicko-2 system", 2022). Each attempt is a
// game against the puzzle; the puzzle's rating comes from the lichess data
// and never changes. No rating periods: the deviation does not grow with
// time.

export interface Glicko2Rating {
  rating: number;
  deviation: number;
  volatility: number;
}

/** Rating of a new user, as on lichess. */
export const INITIAL_PUZZLE_RATING: Glicko2Rating = {
  rating: 1500,
  deviation: 500,
  volatility: 0.09,
};

/** System constant: how much the volatility may change (lichess: 0.75). */
export const GLICKO2_TAU = 0.75;

/** Bounds of the deviation, as on lichess. */
export const MIN_DEVIATION = 45;
export const MAX_DEVIATION = 500;

const SCALE = 173.7178;
const CONVERGENCE = 0.000001;

export interface Glicko2Game {
  opponent: Pick<Glicko2Rating, "rating" | "deviation">;
  /** 1 for a win, 0 for a loss. */
  score: number;
}

function g(phi: number): number {
  return 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
}

/** New volatility, Illinois algorithm (step 5 of the paper). */
function newVolatility(
  sigma: number,
  phi: number,
  v: number,
  delta: number,
  tau: number,
): number {
  const a = Math.log(sigma * sigma);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const d = phi * phi + v + ex;
    return (ex * (delta * delta - d)) / (2 * d * d) - (x - a) / (tau * tau);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * tau) < 0) {
      k++;
    }
    B = a - k * tau;
  }
  let fA = f(A);
  let fB = f(B);
  while (Math.abs(B - A) > CONVERGENCE) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA /= 2;
    }
    B = C;
    fB = fC;
  }
  return Math.exp(A / 2);
}

/**
 * Rating after a set of games (steps 2 to 8 of the paper). The deviation
 * is then kept between `MIN_DEVIATION` and `MAX_DEVIATION`.
 */
export function glicko2Update(
  player: Glicko2Rating,
  games: readonly Glicko2Game[],
  tau: number = GLICKO2_TAU,
): Glicko2Rating {
  if (games.length === 0) {
    return player;
  }
  const mu = (player.rating - 1500) / SCALE;
  const phi = player.deviation / SCALE;
  let vInverse = 0;
  let sum = 0;
  for (const { opponent, score } of games) {
    const muJ = (opponent.rating - 1500) / SCALE;
    const gJ = g(opponent.deviation / SCALE);
    const expected = 1 / (1 + Math.exp(-gJ * (mu - muJ)));
    vInverse += gJ * gJ * expected * (1 - expected);
    sum += gJ * (score - expected);
  }
  const v = 1 / vInverse;
  const delta = v * sum;
  const sigma = newVolatility(player.volatility, phi, v, delta, tau);
  const phiStar = Math.sqrt(phi * phi + sigma * sigma);
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const newMu = mu + newPhi * newPhi * sum;
  return {
    rating: SCALE * newMu + 1500,
    deviation: Math.min(MAX_DEVIATION, Math.max(MIN_DEVIATION, SCALE * newPhi)),
    volatility: sigma,
  };
}

/** Rating after one attempt at a puzzle. */
export function ratingAfterPuzzle(
  player: Glicko2Rating,
  puzzle: { rating: number; ratingDeviation: number },
  success: boolean,
): Glicko2Rating {
  return glicko2Update(player, [
    {
      opponent: { rating: puzzle.rating, deviation: puzzle.ratingDeviation },
      score: success ? 1 : 0,
    },
  ]);
}

/** Rating shown to the user. */
export function displayedRating(rating: Pick<Glicko2Rating, "rating">): number {
  return Math.round(rating.rating);
}

/** Change shown after an attempt (« +12 », « −9 »), on rounded ratings. */
export function ratingChange(
  before: Pick<Glicko2Rating, "rating">,
  after: Pick<Glicko2Rating, "rating">,
): number {
  return displayedRating(after) - displayedRating(before);
}
