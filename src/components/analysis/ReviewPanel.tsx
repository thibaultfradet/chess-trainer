import { useMemo } from "react";
import { fr } from "../../i18n/fr.ts";
import { moveLabel } from "../../i18n/notation.ts";
import type { AnalysisRecord } from "../../services/db/schema.ts";
import {
  analysisStore,
  useAnalysisStore,
  type LoadedGame,
  type ReviewTab,
} from "../../stores/analysisStore.ts";
import { Tabs, type TabItem } from "../common/Tabs.tsx";
import { assistanceText } from "./analysisFormat.ts";
import { CoachSummary } from "./CoachSummary.tsx";
import { EvalGraph } from "./EvalGraph.tsx";
import { MoveCard } from "./MoveCard.tsx";
import { MoveList } from "./MoveList.tsx";
import { NavigationBar } from "./NavigationBar.tsx";
import { navigationTarget, type NavigationAction } from "./navigation.ts";
import { ReportSummary } from "./ReportSummary.tsx";
import { RetryPanel } from "./RetryPanel.tsx";
import styles from "./ReviewPanel.module.css";
import {
  moveRows,
  openingAfter,
  type GameMove,
  type LineMove,
} from "./review.ts";
import { useNavigationKeys } from "./useNavigationKeys.ts";

const labels = fr.pages.analysis;

const TABS: readonly TabItem<ReviewTab>[] = [
  { key: "report", label: labels.tabs.report },
  { key: "moves", label: labels.tabs.moves },
];

export interface ReviewPanelProps {
  game: LoadedGame;
  analysis: AnalysisRecord;
  /** Moves of the game in French SAN. */
  moves: readonly GameMove[];
  /** Principal variation of the current move. */
  line: readonly LineMove[];
}

// Right panel once the game is analysed, docs/UI.md §4 and decisions R4 to
// R16: "Rapport" and "Coups" tabs, navigation bar and keyboard.
export function ReviewPanel({ game, analysis, moves, line }: ReviewPanelProps) {
  const ply = useAnalysisStore((state) => state.ply);
  const tab = useAnalysisStore((state) => state.tab);
  const preview = useAnalysisStore((state) => state.preview);
  const retry = useAnalysisStore((state) => state.retry);
  const {
    goTo,
    step,
    setTab,
    flip,
    previewLine,
    previewBest,
    backToGame,
    startRetry,
    showSolution,
    quitRetry,
  } = analysisStore.getState();

  const lastPly = game.moves.length;
  const rows = useMemo(() => moveRows(moves), [moves]);
  const classifications = useMemo(
    () => analysis.moves.map((move) => move.classification),
    [analysis],
  );
  const current = ply > 0 ? analysis.moves[ply - 1] : undefined;
  const retried = retry ? analysis.moves[retry.moveIndex] : undefined;

  // A step plays the sound of its move; a jump (⏮ ⏭, list, graph) is silent.
  const navigate = (action: NavigationAction) => {
    if (action === "previous" || action === "next") {
      step(action === "next" ? 1 : -1);
    } else {
      goTo(navigationTarget(action, analysisStore.getState().ply, lastPly));
    }
  };
  useNavigationKeys(true, navigate);

  const labelOf = (position: number) => {
    const move = moves[position - 1];
    return move
      ? moveLabel(move.fullmoves, move.color, move.san)
      : labels.card.start;
  };

  return (
    <div className={styles.review}>
      <Tabs
        items={TABS}
        active={tab}
        onChange={setTab}
        className={styles.tabs}
        panelClassName={styles.tabPanel}
      >
        {tab === "report" ? (
          <div className={styles.report}>
            <ReportSummary
              analysis={analysis}
              players={{ white: game.record.white, black: game.record.black }}
              assistance={assistanceText(game.record)}
              coachSummary={<CoachSummary />}
              graph={
                <EvalGraph
                  moves={analysis.moves}
                  ply={ply}
                  labelOf={labelOf}
                  onSelect={goTo}
                />
              }
              onReview={() => setTab("moves")}
            />
          </div>
        ) : (
          <div className={styles.moves}>
            {retry && retried ? (
              <RetryPanel
                status={retry.status}
                color={retried.color}
                onShowSolution={showSolution}
                onQuit={quitRetry}
              />
            ) : (
              <MoveCard
                move={moves[ply - 1] ?? null}
                classification={current?.classification ?? null}
                opening={
                  current?.classification === "book"
                    ? openingAfter(current)
                    : null
                }
                line={line}
                preview={preview}
                onPreviewLine={previewLine}
                onBackToGame={backToGame}
                onRetry={startRetry}
                onShowBest={previewBest}
              />
            )}
            <div className={styles.list}>
              <MoveList
                rows={rows}
                classifications={classifications}
                ply={ply}
                onSelect={goTo}
              />
            </div>
          </div>
        )}
      </Tabs>
      <NavigationBar
        ply={ply}
        lastPly={lastPly}
        onNavigate={navigate}
        onFlip={flip}
      />
    </div>
  );
}
