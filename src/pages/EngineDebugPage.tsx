import type { FormEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { parsePosition } from "../domain/position.ts";
import type { Score } from "../domain/types.ts";
import { fr } from "../i18n/fr.ts";
import type { AnalysisProgress } from "../services/engine/EngineClient.ts";
import {
  EngineCancelledError,
  EngineClient,
  EngineDisposedError,
} from "../services/engine/EngineClient.ts";
import { connectStockfish } from "../services/engine/stockfishWorker.ts";
import styles from "./EngineDebugPage.module.css";

const labels = fr.pages.debugEngine;

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

type Status = keyof typeof labels.status;

interface EngineInfo {
  name: string;
  threads: string;
  hash: string;
}

/** Score from White's point of view: `+0.25`, `-1.30`, `M4`, `-M4`. */
function formatScore(score: Score): string {
  if (score.kind === "mate") {
    return score.value > 0 ? `M${score.value}` : `-M${-score.value}`;
  }
  const pawns = (score.value / 100).toFixed(2);
  return score.value > 0 ? `+${pawns}` : pawns;
}

function formatNumber(value: number | undefined): string {
  return value === undefined ? "–" : value.toLocaleString("fr-FR");
}

/**
 * Engine debug page (/debug/moteur, not linked in the navigation): checks
 * that the multithreaded engine loads and searches.
 */
export function EngineDebugPage() {
  const clientRef = useRef<EngineClient | null>(null);
  const searchIdRef = useRef(0);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<EngineInfo | null>(null);
  const [fen, setFen] = useState(START_FEN);
  const [fenError, setFenError] = useState(false);
  const [depth, setDepth] = useState(18);
  const [multiPv, setMultiPv] = useState(2);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);

  useEffect(() => {
    const client = new EngineClient(connectStockfish);
    clientRef.current = client;
    client.init().then(
      () => {
        setInfo({
          name: client.name ?? "–",
          threads: client.getOption("Threads") ?? "–",
          hash: client.getOption("Hash") ?? "–",
        });
        setStatus("ready");
      },
      (reason: unknown) => {
        if (!(reason instanceof EngineDisposedError)) {
          setError(reason instanceof Error ? reason.message : String(reason));
          setStatus("error");
        }
      },
    );
    return () => {
      client.dispose();
      clientRef.current = null;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = clientRef.current;
    if (!client) {
      return;
    }
    const position = fen.trim();
    try {
      parsePosition(position);
    } catch {
      setFenError(true);
      return;
    }
    setFenError(false);
    const searchId = ++searchIdRef.current;
    const isCurrent = () => searchIdRef.current === searchId;
    setProgress(null);
    setError(null);
    setStatus("analysing");
    try {
      const result = await client.analyse(
        position,
        { depth, multiPv, preempt: true },
        (p) => {
          if (isCurrent()) {
            setProgress(p);
          }
        },
      );
      if (isCurrent()) {
        setProgress((previous) => ({ ...previous, eval: result }));
        setStatus("done");
      }
    } catch (reason) {
      if (
        reason instanceof EngineCancelledError ||
        reason instanceof EngineDisposedError
      ) {
        return;
      }
      setError(reason instanceof Error ? reason.message : String(reason));
      setStatus("error");
    }
  }

  const lines = progress?.eval.lines ?? [];

  return (
    <main className={styles.page}>
      <h1>{labels.title}</h1>

      <form className={styles.form} onSubmit={handleSubmit}>
        <label className={styles.fen}>
          {labels.fen}
          <input
            value={fen}
            onChange={(event) => setFen(event.target.value)}
            spellCheck={false}
            aria-invalid={fenError}
          />
        </label>
        <label>
          {labels.depth}
          <input
            type="number"
            min={1}
            max={99}
            value={depth}
            onChange={(event) => setDepth(Number(event.target.value))}
          />
        </label>
        <label>
          {labels.multiPv}
          <input
            type="number"
            min={1}
            max={10}
            value={multiPv}
            onChange={(event) => setMultiPv(Number(event.target.value))}
          />
        </label>
        <button
          type="submit"
          disabled={status === "loading" || status === "error"}
        >
          {labels.analyse}
        </button>
      </form>
      {fenError && <p className={styles.error}>{labels.invalidFen}</p>}

      <dl className={styles.facts}>
        <dt>{labels.engine}</dt>
        <dd>{info?.name ?? "–"}</dd>
        <dt>{labels.isolation}</dt>
        <dd>{globalThis.crossOriginIsolated ? labels.yes : labels.no}</dd>
        <dt>{labels.cores}</dt>
        <dd>{navigator.hardwareConcurrency}</dd>
        <dt>{labels.threads}</dt>
        <dd data-testid="engine-threads">{info?.threads ?? "–"}</dd>
        <dt>{labels.hash}</dt>
        <dd>{info?.hash ?? "–"}</dd>
      </dl>

      <p className={styles.status} data-testid="engine-status">
        {labels.status[status]}
        {error && ` : ${error}`}
      </p>

      <dl className={styles.facts}>
        <dt>{labels.depth}</dt>
        <dd>{formatNumber(progress?.eval.depth)}</dd>
        <dt>{labels.seldepth}</dt>
        <dd>{formatNumber(progress?.seldepth)}</dd>
        <dt>{labels.nps}</dt>
        <dd data-testid="engine-nps">{formatNumber(progress?.nps)}</dd>
        <dt>{labels.nodes}</dt>
        <dd>{formatNumber(progress?.nodes)}</dd>
        <dt>{labels.time}</dt>
        <dd>{formatNumber(progress?.time)}</dd>
      </dl>

      <table className={styles.lines}>
        <thead>
          <tr>
            <th>{labels.columns.rank}</th>
            <th>{labels.columns.score}</th>
            <th>{labels.columns.depth}</th>
            <th>{labels.columns.pv}</th>
          </tr>
        </thead>
        <tbody data-testid="engine-lines">
          {lines.map((line) => (
            <tr key={line.multipv}>
              <td>{line.multipv}</td>
              <td>{formatScore(line.score)}</td>
              <td>{line.depth}</td>
              <td className={styles.pv}>{line.pv.join(" ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
