import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Download,
  Eraser,
  GitBranch,
  Highlighter,
  MousePointer2,
  Play,
  RefreshCw,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppSettings,
  ArrowShape,
  ColorSide,
  MoveAnnotation,
  Repertoire,
  ShapeColor,
  SquareHighlight,
} from '../types/chess';
import {
  addMoveToRepertoire,
  deleteMoveBranch,
  exportRepertoireToPGN,
  getAllVariations,
  getFenAtNode,
  getLinePathToNode,
  getMainlinePath,
  getRepertoireStats,
  importPGNIntoRepertoire,
  promoteMoveToMainline,
  updateNodeDetails,
  validateFen,
} from '../utils/repertoireTree';
import { getOpeningExplorerMoves } from '../data/openingLibrary';
import { InteractiveChessboard } from './InteractiveChessboard';
import { VariationTreeView } from './VariationTreeView';
import { soundEngine } from '../utils/sound';
import { Chess } from 'chess.js';

interface RepertoireWorkspaceProps {
  repertoire: Repertoire;
  allRepertoires: Repertoire[];
  settings: AppSettings;
  onUpdateRepertoire: (updated: Repertoire) => void;
  onBack: () => void;
  onPracticeRepertoire: (repertoireId: string) => void;
}

type BuilderTab = 'moves' | 'explorer' | 'variations' | 'pgn';

const ANNOTATIONS: MoveAnnotation[] = ['', '!', '!!', '!?', '?!', '?', '??'];
const DRAW_COLORS: { id: ShapeColor; label: string; bg: string }[] = [
  { id: 'emerald', label: 'Green', bg: 'bg-emerald-500' },
  { id: 'amber', label: 'Amber', bg: 'bg-amber-500' },
  { id: 'rose', label: 'Red', bg: 'bg-rose-500' },
  { id: 'sky', label: 'Blue', bg: 'bg-sky-500' },
];

export const RepertoireWorkspace: React.FC<RepertoireWorkspaceProps> = ({
  repertoire,
  allRepertoires,
  settings,
  onUpdateRepertoire,
  onBack,
  onPracticeRepertoire,
}) => {
  const [activeNodeId, setActiveNodeId] = useState<string | null>(() => {
    const main = getMainlinePath(repertoire);
    return main.length > 0 ? main[0].id : null;
  });
  const [orientation, setOrientation] = useState<ColorSide>(repertoire.side);
  const [activeTab, setActiveTab] = useState<BuilderTab>('moves');
  const [drawMode, setDrawMode] = useState<'move' | 'arrow' | 'highlight'>('move');
  const [drawColor, setDrawColor] = useState<ShapeColor>('emerald');

  // FEN & PGN UI states
  const [fenInput, setFenInput] = useState('');
  const [fenMessage, setFenMessage] = useState<string | null>(null);
  const [showFenTools, setShowFenTools] = useState(false);
  const [pgnInput, setPgnInput] = useState('');
  const [pgnFeedback, setPgnFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeNode = activeNodeId ? repertoire.nodes[activeNodeId] || null : null;
  const currentFen = getFenAtNode(repertoire, activeNodeId);

  const pathToActive = useMemo(
    () => getLinePathToNode(repertoire, activeNodeId),
    [repertoire, activeNodeId]
  );

  const nextChildIds = useMemo(() => {
    return activeNode ? activeNode.children : repertoire.rootChildren;
  }, [activeNode, repertoire.rootChildren]);

  const stats = useMemo(() => getRepertoireStats(repertoire), [repertoire]);
  const variations = useMemo(() => getAllVariations(repertoire), [repertoire]);
  const explorerMoves = useMemo(
    () => getOpeningExplorerMoves(currentFen, allRepertoires),
    [currentFen, allRepertoires]
  );

  const handlePlayMove = (move: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' } | string) => {
    const result = addMoveToRepertoire(repertoire, activeNodeId, move);
    if (!result) return false;

    const chess = new Chess(result.node.fen);
    if (chess.inCheck()) {
      soundEngine.play('check');
    } else if (result.node.san.includes('x')) {
      soundEngine.play('capture');
    } else {
      soundEngine.play('move');
    }

    if (!result.alreadyExisted) {
      onUpdateRepertoire(result.repertoire);
    }
    setActiveNodeId(result.node.id);
    return true;
  };

  const handleStepBack = () => {
    if (!activeNode) return;
    setActiveNodeId(activeNode.parentId);
  };

  const handleStepForward = () => {
    if (nextChildIds.length === 0) return;
    const mainId =
      nextChildIds.find((id) => repertoire.nodes[id]?.isMainline) || nextChildIds[0];
    if (mainId) setActiveNodeId(mainId);
  };

  const handleJumpEnd = () => {
    const rest = getMainlinePath(repertoire, activeNodeId);
    if (rest.length > 0) {
      setActiveNodeId(rest[rest.length - 1].id);
    }
  };

  const handleToggleArrow = (arrow: ArrowShape) => {
    if (!activeNode) return;
    const exists = activeNode.arrows.some(
      (a) => a.from === arrow.from && a.to === arrow.to
    );
    const nextArrows = exists
      ? activeNode.arrows.filter((a) => !(a.from === arrow.from && a.to === arrow.to))
      : [...activeNode.arrows, arrow];
    onUpdateRepertoire(updateNodeDetails(repertoire, activeNode.id, { arrows: nextArrows }));
  };

  const handleToggleHighlight = (hl: SquareHighlight) => {
    if (!activeNode) return;
    const exists = activeNode.highlights.some((h) => h.square === hl.square);
    const nextHighlights = exists
      ? activeNode.highlights.filter((h) => h.square !== hl.square)
      : [...activeNode.highlights, hl];
    onUpdateRepertoire(
      updateNodeDetails(repertoire, activeNode.id, { highlights: nextHighlights })
    );
  };

  const handleClearShapes = () => {
    if (!activeNode) return;
    onUpdateRepertoire(
      updateNodeDetails(repertoire, activeNode.id, { arrows: [], highlights: [] })
    );
  };

  const handleSetCustomRootFen = () => {
    const check = validateFen(fenInput);
    if (!check.valid) {
      setFenMessage(check.error || 'Invalid FEN');
      return;
    }
    if (Object.keys(repertoire.nodes).length > 0) {
      setFenMessage('Starting FEN can only be changed on an empty repertoire before adding moves.');
      return;
    }
    onUpdateRepertoire({
      ...repertoire,
      rootFen: fenInput.trim(),
      updatedAt: Date.now(),
    });
    setFenMessage('Starting FEN updated.');
  };

  const handleCopyFen = () => {
    navigator.clipboard?.writeText(currentFen);
    setFenMessage('Current FEN copied to clipboard.');
  };

  const handleImportPgn = () => {
    const res = importPGNIntoRepertoire(pgnInput, repertoire);
    if (res.error) {
      setPgnFeedback(res.error);
      return;
    }
    onUpdateRepertoire(res.repertoire);
    setPgnFeedback(`Imported ${res.gamesImported} game(s) and added ${res.addedMoves} new move(s).`);
    setPgnInput('');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const res = importPGNIntoRepertoire(text, repertoire);
      if (res.error) {
        setPgnFeedback(res.error);
      } else {
        onUpdateRepertoire(res.repertoire);
        setPgnFeedback(`Loaded ${file.name}: +${res.addedMoves} new moves preserved.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadPgn = () => {
    const pgn = exportRepertoireToPGN(repertoire);
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${repertoire.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyPgn = () => {
    const pgn = exportRepertoireToPGN(repertoire);
    navigator.clipboard?.writeText(pgn);
    setPgnFeedback('Full branching PGN copied to clipboard.');
  };

  return (
    <div className="space-y-4">
      {/* Top Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Back to repertoires"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: repertoire.color }}
              />
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
                {repertoire.name}
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {repertoire.side === 'w' ? 'White Repertoire' : 'Black Repertoire'} ·{' '}
              <span className="tabular-nums">{stats.variationsCount} lines</span> ·{' '}
              <span className="tabular-nums">{stats.totalNodes} moves</span> ·{' '}
              <span className="tabular-nums">{stats.masteryPercent}% mastery</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onPracticeRepertoire(repertoire.id)}
          disabled={stats.userMoves === 0}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4 fill-current" />
          Practice Lines
        </button>
      </div>

      {/* Main Responsive Split */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(340px,500px)_1fr] gap-6 items-start">
        {/* Left Column: Board & Board Controls */}
        <div className="space-y-3">
          <InteractiveChessboard
            fen={currentFen}
            orientation={orientation}
            boardTheme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            showLegalMoves={settings.showLegalMoves}
            drawMode={drawMode}
            drawColor={drawColor}
            lastMove={activeNode ? { from: activeNode.from, to: activeNode.to } : null}
            arrows={activeNode?.arrows || []}
            highlights={activeNode?.highlights || []}
            onMove={handlePlayMove}
            onToggleArrow={handleToggleArrow}
            onToggleHighlight={handleToggleHighlight}
          />

          {/* Move Navigation Bar */}
          <div className="grid grid-cols-5 gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5">
            <button
              type="button"
              onClick={() => setActiveNodeId(null)}
              disabled={!activeNodeId}
              className="min-h-[44px] rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
              title="Start position"
              aria-label="Go to start position"
            >
              <ChevronsLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleStepBack}
              disabled={!activeNodeId}
              className="min-h-[44px] rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
              title="Previous move"
              aria-label="Previous move"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleStepForward}
              disabled={nextChildIds.length === 0}
              className="min-h-[44px] rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
              title="Next move"
              aria-label="Next move"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleJumpEnd}
              disabled={nextChildIds.length === 0}
              className="min-h-[44px] rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
              title="End of line"
              aria-label="Jump to end of mainline"
            >
              <ChevronsRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              className="min-h-[44px] rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Flip board"
              aria-label="Flip board"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {/* Draw Tools & FEN Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDrawMode('move')}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  drawMode === 'move'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                Play
              </button>
              <button
                type="button"
                onClick={() => setDrawMode('arrow')}
                disabled={!activeNode}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
                  drawMode === 'arrow'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Arrow
              </button>
              <button
                type="button"
                onClick={() => setDrawMode('highlight')}
                disabled={!activeNode}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
                  drawMode === 'highlight'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Highlighter className="w-3.5 h-3.5" />
                Mark
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {DRAW_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setDrawColor(c.id)}
                  className={`w-6 h-6 rounded-full ${c.bg} transition-transform ${
                    drawColor === c.id ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-110' : 'opacity-70 hover:opacity-100'
                  }`}
                  aria-label={`Shape color ${c.label}`}
                />
              ))}
              {activeNode && (activeNode.arrows.length > 0 || activeNode.highlights.length > 0) && (
                <button
                  type="button"
                  onClick={handleClearShapes}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Clear arrows and highlights"
                >
                  <Eraser className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFenTools((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                FEN
              </button>
            </div>
          </div>

          {showFenTools && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Current Position FEN
                </span>
                <button
                  type="button"
                  onClick={handleCopyFen}
                  className="text-xs font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy FEN
                </button>
              </div>
              <input
                type="text"
                readOnly
                value={currentFen}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
              />
              <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Custom Starting FEN (empty repertoires)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={fenInput}
                    onChange={(e) => setFenInput(e.target.value)}
                    placeholder="Paste FEN string..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleSetCustomRootFen}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 whitespace-nowrap"
                  >
                    Apply FEN
                  </button>
                </div>
                {fenMessage && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">{fenMessage}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Tree, Annotations, Explorer, Variations, PGN */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {/* Segmented Tabs */}
          <div className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-1 gap-1">
            {(
              [
                { id: 'moves', label: 'Moves' },
                { id: 'explorer', label: 'Explorer' },
                { id: 'variations', label: 'Lines' },
                { id: 'pgn', label: 'PGN' },
              ] as { id: BuilderTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  activeTab === t.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4 sm:p-5 space-y-5">
            {activeTab === 'moves' && (
              <>
                {/* Next Candidate Responses at Current Position */}
                {nextChildIds.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Responses from this position ({nextChildIds.length})
                      </span>
                      <span className="text-xs text-slate-400">
                        Play any other move on the board to add a branch
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {nextChildIds.map((cid) => {
                        const child = repertoire.nodes[cid];
                        if (!child) return null;
                        return (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => setActiveNodeId(cid)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-colors ${
                              child.isMainline
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {child.san}
                            {child.annotation}
                            {child.isMainline ? ' · Main' : ' · Sideline'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Selected Move Editor (Annotation, Mainline Toggle, Comment, Delete) */}
                {activeNode ? (
                  <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                          {Math.ceil(activeNode.ply / 2)}
                          {activeNode.turn === 'w' ? '.' : '...'} {activeNode.san}
                          {activeNode.annotation}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {activeNode.isMainline ? 'Main Line' : 'Sideline'} ·{' '}
                          <span className="tabular-nums">{activeNode.srs.mastery}% mastery</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {!activeNode.isMainline && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateRepertoire(promoteMoveToMainline(repertoire, activeNode.id))
                            }
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 inline-flex items-center gap-1"
                            title="Promote to mainline"
                          >
                            <Star className="w-3.5 h-3.5" />
                            Make Mainline
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const parent = activeNode.parentId;
                            onUpdateRepertoire(deleteMoveBranch(repertoire, activeNode.id));
                            setActiveNodeId(parent);
                          }}
                          className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/15"
                          title="Delete move and branch"
                          aria-label="Delete move and branch"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Annotations */}
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
                        Mark:
                      </span>
                      {ANNOTATIONS.map((ann) => (
                        <button
                          key={ann || 'none'}
                          type="button"
                          onClick={() =>
                            onUpdateRepertoire(
                              updateNodeDetails(repertoire, activeNode.id, { annotation: ann })
                            )
                          }
                          className={`min-w-[32px] h-7 px-2 rounded-md text-xs font-mono font-semibold transition-colors ${
                            activeNode.annotation === ann
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {ann || 'Clear'}
                        </button>
                      ))}
                    </div>

                    {/* Comment Box */}
                    <div>
                      <textarea
                        rows={2}
                        value={activeNode.comment}
                        onChange={(e) =>
                          onUpdateRepertoire(
                            updateNodeDetails(repertoire, activeNode.id, { comment: e.target.value })
                          )
                        }
                        placeholder="Add move explanation, plans, or tactical ideas (auto-saved)..."
                        className="w-full px-3 py-2 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      Opening Introduction Notes
                    </label>
                    <textarea
                      rows={2}
                      value={repertoire.rootComment || ''}
                      onChange={(e) =>
                        onUpdateRepertoire({
                          ...repertoire,
                          rootComment: e.target.value,
                          updatedAt: Date.now(),
                        })
                      }
                      placeholder="Summarize the key strategic ideas of this repertoire..."
                      className="w-full px-3 py-2 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>
                )}

                {/* Complete Branching Tree */}
                <div className="pt-1">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <GitBranch className="w-4 h-4 text-emerald-500" />
                      Opening Tree
                    </h3>
                    {pathToActive.length > 0 && (
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        Depth {pathToActive.length} ply
                      </span>
                    )}
                  </div>
                  <div className="max-h-[340px] overflow-y-auto pr-1">
                    <VariationTreeView
                      repertoire={repertoire}
                      activeNodeId={activeNodeId}
                      onSelectNode={setActiveNodeId}
                    />
                  </div>
                </div>
              </>
            )}

            {activeTab === 'explorer' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-emerald-500" />
                      Opening Explorer
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Tap any candidate move below to play and add it to this repertoire
                    </p>
                  </div>
                </div>

                {explorerMoves.length === 0 ? (
                  <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    No cataloged book moves at this exact position. Play any legal move directly on the board to create your own novelty.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {explorerMoves.map((cand) => (
                      <button
                        key={cand.uci}
                        type="button"
                        onClick={() => handlePlayMove(cand.san)}
                        className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                              {cand.san}
                            </span>
                            {cand.inUserRepertoire && (
                              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                In Repertoire
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {cand.masterSources.length > 0
                              ? cand.masterSources
                                  .slice(0, 2)
                                  .map((s) => `${s.eco} ${s.name}`)
                                  .join(' · ')
                              : cand.repertoireNames.join(' · ')}
                          </p>
                        </div>
                        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap shrink-0">
                          Play +
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'variations' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    All Lines ({variations.length})
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Tap a line to inspect its end position
                  </span>
                </div>

                {variations.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No completed lines yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {variations.map((line, idx) => (
                      <button
                        key={line.leafId}
                        type="button"
                        onClick={() => {
                          setActiveNodeId(line.leafId);
                          setActiveTab('moves');
                        }}
                        className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 bg-slate-50/70 dark:bg-slate-950/50 transition-colors space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            Line {idx + 1} · {line.isMainline ? 'Main Line' : 'Variation'}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {line.mastery}% mastery · {line.dueCount} due
                          </span>
                        </div>
                        <p className="font-mono text-xs text-slate-900 dark:text-slate-100 leading-relaxed">
                          {line.sanLine}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'pgn' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Export PGN
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Exports all mainline moves, branching variations, annotations, and comments.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadPgn}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      Download .pgn
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyPgn}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Copy className="w-4 h-4" />
                      Copy PGN
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Import & Merge PGN
                    </h3>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload .pgn file
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pgn,text/plain"
                      onChange={handleFileImport}
                      className="hidden"
                    />
                  </div>
                  <textarea
                    rows={5}
                    value={pgnInput}
                    onChange={(e) => setPgnInput(e.target.value)}
                    placeholder="Paste PGN with moves, comments {like this}, and variations (1... c5)..."
                    className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={handleImportPgn}
                    disabled={!pgnInput.trim()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-medium"
                  >
                    Merge into Repertoire
                  </button>
                  {pgnFeedback && (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400">{pgnFeedback}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
