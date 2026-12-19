<a id="readme-top"></a>

<div align="center">

<h1>♞ Chess Trainer</h1>

<p>
  <strong>A local-first chess training app: import your games, get a Stockfish-powered review,<br/>
  have an AI coach explain your mistakes, solve puzzles and play against a bot with hints.</strong>
</p>

<p>
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white" />
  <img alt="Stockfish" src="https://img.shields.io/badge/Stockfish-WASM%20%2B%20NNUE-6B8E23" />
  <img alt="Ollama" src="https://img.shields.io/badge/Coach-Ollama-000000?logo=ollama&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/License-GPL--3.0-blue" />
</p>

<p>
  <a href="#features">Features</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#licenses">Licenses</a>
</p>

</div>

---

## About the project

Chess Trainer brings the core of a modern chess training platform to your own machine, with no account and no backend.

- **Everything runs in the browser.** Stockfish runs multithreaded in a Web Worker, your games and settings live in IndexedDB.
- **The AI coach is local too.** It talks to an [Ollama](https://ollama.com/) server on `localhost`. Without Ollama, the app still works and the coach falls back to templated explanations.
- **The only network calls** are the optional imports from the public Chess.com and Lichess APIs, and the one-time download of the puzzle set from the app itself.

> [!NOTE]
> The user interface and the detailed design docs in [`docs/`](docs) are written in **French**. The UX is inspired by Chess.com, but the project uses none of its assets (no logo, name, pieces or characters) and is not affiliated with it.

## Features

### 📥 Game import
- Paste PGN or upload one or more `.pgn` files. Duplicates are skipped and every rejected game comes with a reason (illegal move, unsupported variant…).
- Import by username from **Chess.com** and **Lichess**: last 1, 3 or 12 months, or the full history. *Update* fetches only new games.
- Game list filterable by platform, time control, result and period, with filters kept in the URL.

### 📊 Game review
- Every position analysed by Stockfish in MultiPV 2, at depth 14, 18 or 22. Evaluations are cached, so re-running an analysis reuses previous work.
- **Accuracy** per side, using Lichess's published algorithm, and a **classification** for every move: Brilliant, Excellent, Best, Very good, Good, Book, Forced, Inaccuracy, Mistake, Blunder, Miss.
- Opening name (from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings)), per-category counters, clickable evaluation graph and best-move arrow.
- **Retry mode**: replay any position where you went wrong until you find a good move.
- Keyboard navigation: `←` `→`, `Home`, `End`.

### 🧑‍🏫 AI coach
- The coach **never calculates**. It rephrases facts established by Stockfish and by deterministic code: win% loss, best move and line, hanging pieces, and tactical motifs (fork, pin, skewer, discovered attack, double check, imminent mate, overload, promotion threat, ignored threat).
- Streamed explanations for inaccuracies, mistakes, blunders and missed chances, plus a short comment on brilliant and excellent moves, and an on-demand **game summary**.
- **Every answer is validated.** If it mentions a move that is not in the facts, or uses the wrong notation, it is discarded and replaced by a templated explanation.
- Explanations are cached per game, move and model.

### 🤖 Play against the bot
- 9 levels, from Beginner (≈ 400) to Maximum (≈ 3500). These ratings are engine-scale estimates.
- White, Black or random, untimed or 3+2, 5+0, 10+0, 15+10, 30+0.
- **Two-step hints** (first the piece, then the arrow), takeback, resign and an optional evaluation bar.
- Finished games are saved and can be sent straight to the review, which records how many hints and takebacks you used.

### 🧩 Puzzles
- **300,000 puzzles** from the [Lichess puzzle database](https://database.lichess.org/#puzzles), copied into the browser on first visit.
- **Adaptive rating** with Glicko-2, 5 difficulty levels and **73 themes** (fork, pin, mate in 2, endgames…).
- Two-step hints and *Show solution*. Afterwards, analyse the position with Stockfish or open the source game on Lichess.
- **History**: rating curve, success rate per theme and recent puzzles to replay.

### ♟️ Board
- Right-click to draw arrows (bent ones for knight jumps) and highlight squares, with modifier keys for colours. Drawings stay attached to their position.

## Built with

| Area | Stack |
| --- | --- |
| UI | [React 19](https://react.dev/), TypeScript (strict), CSS Modules, [React Router](https://reactrouter.com/) |
| State | [Zustand](https://zustand.docs.pmnd.rs/) |
| Chess | [chessground](https://github.com/lichess-org/chessground) (board), [chessops](https://github.com/niklasf/chessops) (rules, PGN) |
| Engine | [Stockfish](https://stockfishchess.org/) NNUE, WebAssembly, multithreaded in a Web Worker |
| Storage | IndexedDB through [Dexie](https://dexie.org/) |
| Coach | [Ollama](https://ollama.com/), streamed through a Vite proxy |
| Tooling | [Vite](https://vite.dev/), [pnpm](https://pnpm.io/), [Vitest](https://vitest.dev/), ESLint, Prettier, [Lefthook](https://lefthook.dev/) |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) (developed with v26) and [pnpm](https://pnpm.io/) (developed with v11)
- A recent **Chrome** or **Firefox**, on a screen at least 1024 px wide
- *Optional:* [Ollama](https://ollama.com/) listening on `http://localhost:11434`, for the coach

### Installation

```sh
git clone https://github.com/thibaultfradet/chess-trainer.git
cd chess-trainer
pnpm install
```

`pnpm install` also copies the Stockfish build (`.js` + `.wasm`) from the `stockfish` package into `public/stockfish/`, which is not versioned.

### Run

```sh
pnpm dev        # http://localhost:5173
```

For a production build:

```sh
pnpm build
pnpm preview    # http://localhost:4173
```

In both modes Vite:

- sends the **COOP/COEP** headers (`same-origin` / `require-corp`) that the multithreaded engine needs (`crossOriginIsolated === true`). Without them, the app shows an error banner;
- proxies `/ollama` to `http://localhost:11434`, which avoids CORS issues.

> [!TIP]
> IndexedDB is scoped per origin, so `pnpm dev` (port 5173) and `pnpm preview` (port 4173) each keep their own games and settings.

### Setting up the coach (optional)

```sh
ollama pull qwen3:8b
```

Then pick a model in **Settings**. These models were tested on an M4 Mac with 16 GB of RAM:

| Model | Size | French quality | Notes |
| --- | --- | --- | --- |
| **`qwen3:8b`** | 5.2 GB | Good | Fast. **Default model.** |
| `gemma3:12b` | ≈ 8 GB | Very good | Better writing, slower. |
| `mistral-nemo:12b` | ≈ 7 GB | Very good | Natural tone. |
| `llama3.1:8b` | 4.7 GB | Average | Not recommended for French. |

If the selected model is no longer installed, the app falls back to `qwen3:8b`, then to the first installed model in alphabetical order.

### Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm build` | Type-check and build into `dist/` |
| `pnpm preview` | Serve the production build |
| `pnpm test` | Run the Vitest suite |
| `pnpm lint` | Run ESLint |
| `pnpm typecheck` | Type-check the project |
| `pnpm format` | Format with Prettier |

A **Lefthook** pre-commit hook runs `lint`, `typecheck` and `test` in parallel on every commit.

## Architecture

```
┌──────────────────────── Browser (localhost, Vite) ────────────────────────┐
│  React UI (pages, components)                                             │
│     │                  │                          │                       │
│  Zustand stores     Services                   Pure domain (tested)       │
│                     ├─ engine/ ─► Stockfish Web Worker (WASM, NNUE)       │
│                     ├─ db/     ─► IndexedDB (Dexie)                       │
│                     ├─ import/ ─► api.chess.com, lichess.org              │
│                     └─ coach/  ─► /ollama (Vite proxy) ─► localhost:11434 │
└───────────────────────────────────────────────────────────────────────────┘
```

All non-trivial chess logic lives in `src/domain/` as **pure, unit-tested functions**. Services handle I/O and the UI only renders.

```
src/
├── app/          # routes, layout, sidebar, Ollama status hooks
├── pages/        # Games, Analysis, Play, Puzzles, Settings, engine debug page
├── domain/       # win%, accuracy, classification, openings, SEE, tactics, coach facts, bot rules
├── services/     # engine, IndexedDB, imports, Ollama coach, sounds
├── stores/       # Zustand stores for Analysis, Play and Puzzles
├── components/   # board, move list, evaluation graph, cards…
└── i18n/         # UI strings and French algebraic notation
```

Design docs (in French):

| Document | Content |
| --- | --- |
| [`ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Stack, folder structure, IndexedDB schema |
| [`ANALYSIS.md`](docs/ANALYSIS.md) | Win%, accuracy, move classification, book moves |
| [`COACH.md`](docs/COACH.md) | Facts, tactical motifs, prompt, validation and fallback |
| [`BOT.md`](docs/BOT.md) | Levels, hints, clock |
| [`UI.md`](docs/UI.md) | Layout, theme, copy, sounds |
| [`PUZZLES.md`](docs/PUZZLES.md) | Lichess puzzles, rating, Puzzles page |

An engine diagnostics page, hidden from the navigation, is available at `/debug/moteur`.

<details>
<summary><strong>Updating the bundled data</strong></summary>

#### Openings

The `data/openings/*.tsv` files come from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings). Replace them with the upstream files, then regenerate the position index:

```sh
node scripts/build-openings.mjs
```

Commit both the TSV files and the generated `src/domain/openings.data.json`.

#### Puzzles

`public/puzzles/` is generated from the Lichess export:

```sh
curl -L -o data/puzzles/lichess_db_puzzle.csv.zst https://database.lichess.org/lichess_db_puzzle.csv.zst
pnpm exec tsx scripts/build-puzzles.ts
```

Commit `public/puzzles/`. On the next visit to the Puzzles page, the app detects the new version and re-imports the puzzles without touching your history.

</details>

## Roadmap

- [x] PGN, Chess.com and Lichess import
- [x] Stockfish game review with accuracy and move classification
- [x] Local AI coach with validated, fact-based explanations
- [x] Bot with 9 levels, clock and hints
- [x] Lichess puzzles with adaptive rating and themes
- [x] Board arrows and highlights
- [ ] Better interface
- [ ] English interface
- [ ] Delete imported games from the UI
- [ ] Mobile layout
- [ ] Invalidate coach cache when the analysis depth changes

## Known limitations

- Desktop only (≥ 1024 px), recent Chrome and Firefox.
- No external avatars or images: the `require-corp` COEP header would block them.
- Move classifications follow the spirit of Chess.com without knowing its exact algorithm, so categories may differ. Accuracy follows Lichess's published formula.
- Opening names are in English, as in the source data.
- Bot ratings are approximate, on an engine scale rather than online human ratings.
- Analysis time depends on depth and on the number of CPU cores.
- Coach quality depends on the Ollama model. Invalid answers are replaced by a plainer templated text.

## Licenses

This project is released under the **GPL-3.0** license (see [`LICENSE`](LICENSE)), because it ships components under that license:

| Component | License |
| --- | --- |
| [Stockfish](https://stockfishchess.org/) (`stockfish` npm package) | GPL-3.0 |
| [chessground](https://github.com/lichess-org/chessground) | GPL-3.0-or-later |
| [chessops](https://github.com/niklasf/chessops) | GPL-3.0-or-later |
| **cburnett** pieces (Colin M. L. Burnett), bundled with chessground | GPL-2.0-or-later |
| [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) | CC0 1.0 |
| [Lichess puzzle database](https://database.lichess.org/#puzzles) | CC0 1.0 |
| Sounds by [Kenney](https://kenney.nl/) (`public/sounds/LICENSE.md`) | CC0 1.0 |

Classification and navigation icons were drawn for this project.

## Author

**Thibault Fradet** · [GitHub](https://github.com/thibaultfradet)

<p align="right">(<a href="#readme-top">back to top</a>)</p>
