import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Bot,
  CheckCircle2,
  Eye,
  Flame,
  GitBranch,
  HelpCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  SkipForward,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import {
  AppSettings,
  ArrowShape,
  ColorSide,
  MoveNode,
  Repertoire,
  ReviewGrade,
} from '../types/chess';
import {
  buildTrainingQueue,
  computeNextSRS,
  previewNextIntervalLabel,
  TrainingItem,
} from '../utils/srs';
import {
  formatMoveListCompact,
  getAllVariations,
  STANDARD_FEN,
} from '../utils/repertoireTree';
import { chooseAIMove } from '../utils/chessAI';
import { InteractiveChessboard } from './InteractiveChessboard';
import { soundEngine } from '../utils/sound';

interface PracticeViewProps {
  repertoires: Repertoire[];
  settings: AppSettings;
  initialRepertoireId: string | 'all';
  initialMode?: PracticeMode;
  onUpdateRepertoire: (rep: Repertoire) => void;
  onRecordPractice: (delta: {
    movesReviewed?: number;
    correctCount?: number;
    incorrectCount?: number;
    practiceSeconds?: number;
  }) => void;
}

export type PracticeMode = 'srs' | 'random' | 'lines' | 'ai';

export const PracticeView: React.FC<PracticeViewProps> = ({
  repertoires,
  settings,
  initialRepertoireId,
  initialMode = 'srs',
  onUpdateRepertoire,
  onRecordPractice,
}) => {
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [sideFilter, setSideFilter] = useState<'all' | 'w' | 'b'>('all');
  const [selectedRepId, setSelectedRepId] = useState<string | 'all'>(initialRepertoireId);
  const [srsSubMode, setSrsSubMode] = useState<'due' | 'weak' | 'all'>('due');

  // Session counters
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [sessionMistakes, setSessionMistakes] = useState(0);
  const [sessionStreak, setSessionStreak] = useState(0);
  const sessionStartRef = useRef<number>(Date.now());

  // SRS / Random Training State
  const [queueIndex, setQueueIndex] = useState(0);
  const [hadMistakeOnCurrent, setHadMistakeOnCurrent] = useState(false);
  const [wrongAttemptSan, setWrongAttemptSan] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [solvedCurrent, setSolvedCurrent] = useState(false);
  const [feedbackState, setFeedbackState] = useState<'none' | 'correct' | 'wrong'>('none');

  // Complete Opening Lines Drill State
  const [lineIndex, setLineIndex] = useState(0);
  const [linePlyIndex, setLinePlyIndex] = useState(0);
  const [lineMistake, setLineMistake] = useState(false);
  const [lineComplete, setLineComplete] = useState(false);
  const [lineHistorySans, setLineHistorySans] = useState<string[]>([]);

  // AI Opponent State
  const [aiPlayerSide, setAiPlayerSide] = useState<ColorSide>('w');
  const [aiStrength, setAiStrength] = useState<1 | 2 | 3>(settings.aiStrength);
  const [aiFen, setAiFen] = useState<string>(STANDARD_FEN);
  const [aiMoves, setAiMoves] = useState<string[]>([]);
  const [aiLastMove, setAiLastMove] = useState<{ from: string; to: string } | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [aiStatusNote, setAiStatusNote] = useState<string>('Your move');

  // Sync external initialRepertoireId changes
  useEffect(() => {
    setSelectedRepId(initialRepertoireId);
    setQueueIndex(0);
    setLineIndex(0);
    setLinePlyIndex(0);
  }, [initialRepertoireId]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Periodically flush practice seconds
  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - sessionStartRef.current) / 1000);
      if (elapsed >= 10) {
        sessionStartRef.current = Date.now();
        onRecordPractice({ practiceSeconds: elapsed });
      }
    }, 10000);
    return () => {
      clearInterval(interval);
      const elapsed = Math.floor((Date.now() - sessionStartRef.current) / 1000);
      if (elapsed > 0) {
        sessionStartRef.current = Date.now();
        onRecordPractice({ practiceSeconds: elapsed });
      }
    };
  }, [onRecordPractice]);

  // Build SRS / Random Queue
  const trainingQueue = useMemo<TrainingItem[]>(() => {
    const qMode = mode === 'random' ? 'random' : srsSubMode;
    return buildTrainingQueue(repertoires, {
      sideFilter,
      repertoireId: selectedRepId,
      mode: qMode,
    });
  }, [repertoires, sideFilter, selectedRepId, mode, srsSubMode]);

  const currentItem: TrainingItem | null =
    trainingQueue.length > 0 ? trainingQueue[queueIndex % trainingQueue.length] : null;

  const resetCurrentCardState = () => {
    setHadMistakeOnCurrent(false);
    setWrongAttemptSan(null);
    setShowHint(false);
    setSolvedCurrent(false);
    setFeedbackState('none');
  };

  const handleSRSMove = (move: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }) => {
    if (!currentItem || solvedCurrent) return false;
    const chess = new Chess(currentItem.beforeFen);
    let played;
    try {
      played = chess.move(move);
    } catch {
      return false;
    }
    if (!played) return false;

    const uci = `${played.from}${played.to}${played.promotion || ''}`;
    const isTarget =
      uci === currentItem.targetNode.uci ||
      currentItem.acceptedSiblings.includes(played.san);

    if (isTarget) {
      soundEngine.play(chess.inCheck() ? 'check' : played.san.includes('x') ? 'capture' : 'move');
      setFeedbackState('correct');
      setSolvedCurrent(true);
      setWrongAttemptSan(null);
      setSessionCorrect((c) => c + 1);
      setSessionStreak((s) => s + 1);
      return true;
    }

    // Wrong move!
    soundEngine.play('error');
    setFeedbackState('wrong');
    setHadMistakeOnCurrent(true);
    setWrongAttemptSan(played.san);
    setShowHint(true);
    setSessionMistakes((m) => m + 1);
    setSessionStreak(0);
    return false;
  };

  const handleGradeCard = (grade: ReviewGrade) => {
    if (!currentItem) return;
    const rep = repertoires.find((r) => r.id === currentItem.repertoireId);
    if (!rep) return;
    const node = rep.nodes[currentItem.targetNodeId];
    if (!node) return;

    const nextSrs = computeNextSRS(node.srs, grade, hadMistakeOnCurrent);
    const updatedRep: Repertoire = {
      ...rep,
      nodes: {
        ...rep.nodes,
        [node.id]: {
          ...node,
          srs: nextSrs,
        },
      },
      updatedAt: Date.now(),
    };
    onUpdateRepertoire(updatedRep);
    onRecordPractice({
      movesReviewed: 1,
      correctCount: hadMistakeOnCurrent || grade === 'again' ? 0 : 1,
      incorrectCount: hadMistakeOnCurrent || grade === 'again' ? 1 : 0,
    });

    if (grade === 'good' || grade === 'easy') {
      soundEngine.play('success');
    }

    resetCurrentCardState();
    setQueueIndex((i) => i + 1);
  };

  // --- Complete Opening Lines Mode ---
  const allLineEntries = useMemo(() => {
    const out: { repertoire: Repertoire; nodes: MoveNode[]; sanLine: string }[] = [];
    for (const rep of repertoires) {
      if (sideFilter !== 'all' && rep.side !== sideFilter) continue;
      if (selectedRepId !== 'all' && rep.id !== selectedRepId) continue;
      const vars = getAllVariations(rep);
      for (const v of vars) {
        out.push({ repertoire: rep, nodes: v.nodes, sanLine: v.sanLine });
      }
    }
    return out;
  }, [repertoires, sideFilter, selectedRepId]);

  const activeLine =
    allLineEntries.length > 0 ? allLineEntries[lineIndex % allLineEntries.length] : null;

  // Auto-play opponent moves in Complete Opening Lines mode
  useEffect(() => {
    if (mode !== 'lines' || !activeLine || lineComplete) return;
    if (linePlyIndex >= activeLine.nodes.length) {
      setLineComplete(true);
      soundEngine.play('success');
      return;
    }

    const expectedNode = activeLine.nodes[linePlyIndex];
    if (expectedNode.turn !== activeLine.repertoire.side) {
      const timer = setTimeout(() => {
        soundEngine.play(expectedNode.san.includes('x') ? 'capture' : 'move');
        setLineHistorySans((prev) => [...prev, expectedNode.san]);
        setLinePlyIndex((p) => p + 1);
        setFeedbackState('none');
      }, 360);
      return () => clearTimeout(timer);
    }
  }, [mode, activeLine, linePlyIndex, lineComplete]);

  const activeLineBoardFen = useMemo(() => {
    if (!activeLine) return STANDARD_FEN;
    if (linePlyIndex === 0) return activeLine.repertoire.rootFen;
    const prevNode = activeLine.nodes[Math.min(linePlyIndex - 1, activeLine.nodes.length - 1)];
    return prevNode?.fen || activeLine.repertoire.rootFen;
  }, [activeLine, linePlyIndex]);

  const activeLineLastMove = useMemo(() => {
    if (!activeLine || linePlyIndex === 0) return null;
    const prevNode = activeLine.nodes[linePlyIndex - 1];
    return prevNode ? { from: prevNode.from, to: prevNode.to } : null;
  }, [activeLine, linePlyIndex]);

  const handleLineMove = (move: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }) => {
    if (!activeLine || lineComplete) return false;
    const expected = activeLine.nodes[linePlyIndex];
    if (!expected || expected.turn !== activeLine.repertoire.side) return false;

    const chess = new Chess(activeLineBoardFen);
    let played;
    try {
      played = chess.move(move);
    } catch {
      return false;
    }
    if (!played) return false;

    const uci = `${played.from}${played.to}${played.promotion || ''}`;
    if (uci === expected.uci) {
      soundEngine.play(chess.inCheck() ? 'check' : played.san.includes('x') ? 'capture' : 'move');
      setFeedbackState('correct');
      setWrongAttemptSan(null);
      setLineHistorySans((prev) => [...prev, played.san]);

      // Update SRS quietly for this move
      const nextSrs = computeNextSRS(expected.srs, lineMistake ? 'hard' : 'good', lineMistake);
      const updatedRep: Repertoire = {
        ...activeLine.repertoire,
        nodes: {
          ...activeLine.repertoire.nodes,
          [expected.id]: { ...expected, srs: nextSrs },
        },
        updatedAt: Date.now(),
      };
      onUpdateRepertoire(updatedRep);
      onRecordPractice({
        movesReviewed: 1,
        correctCount: lineMistake ? 0 : 1,
        incorrectCount: lineMistake ? 1 : 0,
      });

      setSessionCorrect((c) => c + 1);
      setLineMistake(false);
      setShowHint(false);
      setLinePlyIndex((p) => p + 1);
      return true;
    }

    soundEngine.play('error');
    setFeedbackState('wrong');
    setLineMistake(true);
    setWrongAttemptSan(played.san);
    setShowHint(true);
    setSessionMistakes((m) => m + 1);
    return false;
  };

  const jumpToNextLine = (random = false) => {
    if (allLineEntries.length === 0) return;
    const nextIdx = random
      ? Math.floor(Math.random() * allLineEntries.length)
      : (lineIndex + 1) % allLineEntries.length;
    setLineIndex(nextIdx);
    setLinePlyIndex(0);
    setLineMistake(false);
    setLineComplete(false);
    setLineHistorySans([]);
    setWrongAttemptSan(null);
    setShowHint(false);
    setFeedbackState('none');
  };

  // --- AI Opponent Mode ---
  const startNewAIGame = (playerSide: ColorSide = aiPlayerSide) => {
    setAiPlayerSide(playerSide);
    setAiFen(STANDARD_FEN);
    setAiMoves([]);
    setAiLastMove(null);
    setAiThinking(false);
    setAiStatusNote(playerSide === 'w' ? 'Your move (White)' : 'AI is opening...');
  };

  useEffect(() => {
    if (mode !== 'ai') return;
    const chess = new Chess(aiFen);
    if (chess.isGameOver()) {
      if (chess.isCheckmate()) {
        const winner = chess.turn() === 'w' ? 'Black' : 'White';
        setAiStatusNote(`Checkmate! ${winner} wins.`);
      } else {
        setAiStatusNote('Game drawn.');
      }
      setAiThinking(false);
      return;
    }

    if (chess.turn() !== aiPlayerSide) {
      setAiThinking(true);
      setAiStatusNote('AI is thinking...');
      const timer = setTimeout(() => {
        // Prefer repertoire book move if selected repertoire has a matching move
        let chosenFromRep: { from: string; to: string; san: string; promotion?: 'q' | 'r' | 'b' | 'n' } | null = null;
        const activeRep =
          selectedRepId !== 'all'
            ? repertoires.find((r) => r.id === selectedRepId)
            : repertoires.find((r) => r.side === aiPlayerSide);

        if (activeRep) {
          const matchingNode = Object.values(activeRep.nodes).find(
            (n) => n.fen.split(' ').slice(0, 4).join(' ') === aiFen.split(' ').slice(0, 4).join(' ')
          );
          if (matchingNode && matchingNode.children.length > 0) {
            const randChildId =
              matchingNode.children[Math.floor(Math.random() * matchingNode.children.length)];
            const child = activeRep.nodes[randChildId];
            if (child) chosenFromRep = child;
          } else if (
            aiMoves.length === 0 &&
            activeRep.rootChildren.length > 0 &&
            aiPlayerSide === 'b'
          ) {
            const randRootId =
              activeRep.rootChildren[Math.floor(Math.random() * activeRep.rootChildren.length)];
            const child = activeRep.nodes[randRootId];
            if (child) chosenFromRep = child;
          }
        }

        const c = new Chess(aiFen);
        const aiPick = chosenFromRep ? chosenFromRep : chooseAIMove(aiFen, aiStrength);
        const mv = aiPick
          ? c.move({
              from: aiPick.from,
              to: aiPick.to,
              ...(aiPick.promotion ? { promotion: aiPick.promotion } : {}),
            })
          : null;

        if (mv) {
          soundEngine.play(c.inCheck() ? 'check' : mv.san.includes('x') ? 'capture' : 'move');
          setAiFen(c.fen());
          setAiMoves((prev) => [...prev, mv.san]);
          setAiLastMove({ from: mv.from, to: mv.to });
          setAiStatusNote(
            c.isCheckmate()
              ? 'Checkmate!'
              : c.isDraw()
              ? 'Draw!'
              : chosenFromRep
              ? `AI played book move ${mv.san}`
              : `AI played ${mv.san}`
          );
        }
        setAiThinking(false);
      }, 420);

      return () => clearTimeout(timer);
    }
  }, [mode, aiFen, aiPlayerSide, aiStrength, selectedRepId, repertoires, aiMoves.length]);

  const handleAIMove = (move: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }) => {
    if (aiThinking) return false;
    const chess = new Chess(aiFen);
    if (chess.turn() !== aiPlayerSide || chess.isGameOver()) return false;
    try {
      const mv = chess.move(move);
      if (!mv) return false;
      soundEngine.play(chess.inCheck() ? 'check' : mv.san.includes('x') ? 'capture' : 'move');
      setAiFen(chess.fen());
      setAiMoves((prev) => [...prev, mv.san]);
      setAiLastMove({ from: mv.from, to: mv.to });
      onRecordPractice({ movesReviewed: 1, correctCount: 1 });
      return true;
    } catch {
      return false;
    }
  };

  const accuracyPct =
    sessionCorrect + sessionMistakes > 0
      ? Math.round((sessionCorrect / (sessionCorrect + sessionMistakes)) * 100)
      : 100;

  // Board props computed per mode
  let boardFen = STANDARD_FEN;
  let boardOrientation: ColorSide = 'w';
  let boardAllowedSide: ColorSide | 'both' = 'w';
  let boardLastMove: { from: string; to: string } | null = null;
  let boardArrows: ArrowShape[] = [];
  let boardHintArrow: ArrowShape | null = null;

  if (mode === 'srs' || mode === 'random') {
    if (currentItem) {
      boardFen = solvedCurrent ? currentItem.targetNode.fen : currentItem.beforeFen;
      boardOrientation = currentItem.side;
      boardAllowedSide = solvedCurrent ? 'both' : currentItem.side;
      boardLastMove = solvedCurrent
        ? { from: currentItem.targetNode.from, to: currentItem.targetNode.to }
        : currentItem.opponentLastMove;
      boardArrows = solvedCurrent ? currentItem.targetNode.arrows : [];
      if (showHint && !solvedCurrent) {
        boardHintArrow = {
          from: currentItem.targetNode.from,
          to: currentItem.targetNode.to,
          color: 'emerald',
        };
      }
    }
  } else if (mode === 'lines') {
    if (activeLine) {
      boardFen = activeLineBoardFen;
      boardOrientation = activeLine.repertoire.side;
      boardAllowedSide = activeLine.repertoire.side;
      boardLastMove = activeLineLastMove;
      const expected = activeLine.nodes[linePlyIndex];
      if (showHint && expected) {
        boardHintArrow = { from: expected.from, to: expected.to, color: 'emerald' };
      }
    }
  } else if (mode === 'ai') {
    boardFen = aiFen;
    boardOrientation = aiPlayerSide;
    boardAllowedSide = aiPlayerSide;
    boardLastMove = aiLastMove;
  }

  return (
    <div className="space-y-5">
      {/* Mode Switcher & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Training Arena
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Session: <span className="tabular-nums font-medium">{sessionCorrect} correct</span> ·{' '}
            <span className="tabular-nums font-medium">{accuracyPct}% accuracy</span> ·{' '}
            <span className="tabular-nums font-medium">{sessionStreak} streak</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedRepId}
            onChange={(e) => {
              setSelectedRepId(e.target.value);
              setQueueIndex(0);
              setLineIndex(0);
              setLinePlyIndex(0);
              resetCurrentCardState();
            }}
            className="min-h-[42px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white"
          >
            <option value="all">All Repertoires</option>
            {repertoires.map((r) => (
              <option key={r.id} value={r.id}>
                {r.side === 'w' ? 'White' : 'Black'}: {r.name}
              </option>
            ))}
          </select>

          <div className="flex items-center p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            {(['all', 'w', 'b'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSideFilter(s);
                  setQueueIndex(0);
                  setLineIndex(0);
                  setLinePlyIndex(0);
                  resetCurrentCardState();
                }}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium transition-colors ${
                  sideFilter === s
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {s === 'all' ? 'Both' : s === 'w' ? 'White' : 'Black'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {(
          [
            { id: 'srs', label: 'Spaced Review', icon: Target },
            { id: 'lines', label: 'Complete Lines', icon: GitBranch },
            { id: 'random', label: 'Random Drill', icon: Shuffle },
            { id: 'ai', label: 'Play vs AI', icon: Bot },
          ] as const
        ).map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                resetCurrentCardState();
                setFeedbackState('none');
              }}
              className={`min-h-[46px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ${
                active
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Arena Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(340px,500px)_1fr] gap-6 items-start">
        <div>
          <InteractiveChessboard
            fen={boardFen}
            orientation={boardOrientation}
            boardTheme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            showLegalMoves={settings.showLegalMoves}
            interactive={
              mode === 'ai'
                ? !aiThinking
                : mode === 'lines'
                ? Boolean(activeLine && !lineComplete)
                : Boolean(currentItem && !solvedCurrent)
            }
            allowedSide={boardAllowedSide}
            lastMove={boardLastMove}
            arrows={boardArrows}
            hintArrow={boardHintArrow}
            feedbackState={feedbackState}
            onMove={
              mode === 'ai'
                ? handleAIMove
                : mode === 'lines'
                ? handleLineMove
                : handleSRSMove
            }
          />
        </div>

        {/* Right Side Control Panel */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
          {(mode === 'srs' || mode === 'random') && (
            <>
              {mode === 'srs' && (
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                  {(
                    [
                      { id: 'due', label: 'Due Reviews' },
                      { id: 'weak', label: 'Weak Lines' },
                      { id: 'all', label: 'All Moves' },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setSrsSubMode(sub.id);
                        setQueueIndex(0);
                        resetCurrentCardState();
                      }}
                      className={`flex-1 min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
                        srsSubMode === sub.id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              )}

              {!currentItem ? (
                <div className="py-8 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {srsSubMode === 'due'
                      ? 'All scheduled reviews complete'
                      : 'No matching training moves'}
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    {srsSubMode === 'due'
                      ? 'You have cleared every due move for this selection. Switch to All Moves, Random Drill, or Complete Lines for unlimited practice.'
                      : 'Add moves to your repertoires or broaden the side/repertoire filter above.'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSrsSubMode('all');
                        setQueueIndex(0);
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium"
                    >
                      Practice All Moves
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('random')}
                      className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      Random Drill
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: currentItem.repertoireColor }}
                      />
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {currentItem.repertoireName}
                      </span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {(queueIndex % trainingQueue.length) + 1} / {trainingQueue.length}
                    </span>
                  </div>

                  {/* Preceding moves context */}
                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Line up to this position:
                    </p>
                    <p className="font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                      {currentItem.pathNodes.length > 0
                        ? formatMoveListCompact(currentItem.pathNodes)
                        : 'Starting position — play your first move'}
                    </p>
                  </div>

                  {/* Prompt / Feedback Status */}
                  {!solvedCurrent ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-base font-semibold text-slate-900 dark:text-white">
                          Find {currentItem.side === 'w' ? 'White' : 'Black'}&apos;s repertoire move
                        </p>
                        <span className="font-mono text-xs tabular-nums text-slate-500">
                          Mastery {currentItem.targetNode.srs.mastery}%
                        </span>
                      </div>

                      {wrongAttemptSan && (
                        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-600 dark:text-rose-400">
                          <XCircle className="w-4 h-4 shrink-0" />
                          <span>
                            <strong className="font-mono">{wrongAttemptSan}</strong> is not in your repertoire here. Expected{' '}
                            <strong className="font-mono">{currentItem.targetNode.san}</strong> (highlighted on board).
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setShowHint(true)}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <HelpCircle className="w-4 h-4" />
                          Show Hint
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowHint(true);
                            setHadMistakeOnCurrent(true);
                            setSolvedCurrent(true);
                          }}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Eye className="w-4 h-4" />
                          Reveal Move
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetCurrentCardState();
                            setQueueIndex((i) => i + 1);
                          }}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5"
                        >
                          <SkipForward className="w-4 h-4" />
                          Skip
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                        <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                            {currentItem.targetNode.san}
                            {currentItem.targetNode.annotation}
                            {hadMistakeOnCurrent ? ' — Reviewed after hint' : ' — Correct!'}
                          </p>
                          {currentItem.targetNode.comment && (
                            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                              {currentItem.targetNode.comment}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                          Rate recall to schedule next spaced repetition review:
                        </p>
                        <div className="grid grid-cols-4 gap-2">
                          {(
                            [
                              {
                                grade: 'again' as ReviewGrade,
                                label: 'Again',
                                cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25 border-rose-500/30',
                              },
                              {
                                grade: 'hard' as ReviewGrade,
                                label: 'Hard',
                                cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 border-amber-500/30',
                              },
                              {
                                grade: 'good' as ReviewGrade,
                                label: 'Good',
                                cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 border-emerald-500/30',
                              },
                              {
                                grade: 'easy' as ReviewGrade,
                                label: 'Easy',
                                cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 hover:bg-sky-500/25 border-sky-500/30',
                              },
                            ]
                          ).map((btn) => (
                            <button
                              key={btn.grade}
                              type="button"
                              onClick={() => handleGradeCard(btn.grade)}
                              className={`min-h-[52px] px-2 py-2 rounded-xl border text-center transition-colors flex flex-col items-center justify-center ${btn.cls}`}
                            >
                              <span className="text-xs font-bold">{btn.label}</span>
                              <span className="text-[11px] font-mono opacity-80">
                                {previewNextIntervalLabel(currentItem.targetNode.srs, btn.grade)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {mode === 'lines' && (
            <>
              {!activeLine ? (
                <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No opening lines found for this selection.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {activeLine.repertoire.name}
                      </p>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Line {(lineIndex % allLineEntries.length) + 1} of {allLineEntries.length}
                      </h3>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      Move {Math.min(linePlyIndex, activeLine.nodes.length)} / {activeLine.nodes.length}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-200"
                      style={{
                        width: `${Math.round(
                          (Math.min(linePlyIndex, activeLine.nodes.length) /
                            Math.max(1, activeLine.nodes.length)) *
                            100
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 min-h-[72px]">
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Moves Played</p>
                    <p className="font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                      {lineHistorySans.length > 0
                        ? lineHistorySans
                            .map((s, idx) => (idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ${s}` : s))
                            .join(' ')
                        : 'Starting position'}
                    </p>
                  </div>

                  {wrongAttemptSan && !lineComplete && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs sm:text-sm text-rose-600 dark:text-rose-400">
                      <strong className="font-mono">{wrongAttemptSan}</strong> isn&apos;t the repertoire move. Play{' '}
                      <strong className="font-mono">{activeLine.nodes[linePlyIndex]?.san}</strong>.
                    </div>
                  )}

                  {lineComplete ? (
                    <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                      <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold">
                        <Sparkles className="w-5 h-5" />
                        Complete line mastered!
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => jumpToNextLine(false)}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Next Line
                        </button>
                        <button
                          type="button"
                          onClick={() => jumpToNextLine(true)}
                          className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                        >
                          <Shuffle className="w-3.5 h-3.5" />
                          Random Line
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                      >
                        <HelpCircle className="w-4 h-4" />
                        Hint
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLinePlyIndex(0);
                          setLineHistorySans([]);
                          setLineComplete(false);
                          setWrongAttemptSan(null);
                          setShowHint(false);
                        }}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Restart Line
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToNextLine(false)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                      >
                        <SkipForward className="w-4 h-4" />
                        Next Line
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {mode === 'ai' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Play Against Chess AI
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tests your opening repertoire with live local engine responses
                  </p>
                </div>
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {aiStatusNote}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Your Side
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => startNewAIGame('w')}
                      className={`min-h-[36px] rounded-lg text-xs font-medium ${
                        aiPlayerSide === 'w'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      White
                    </button>
                    <button
                      type="button"
                      onClick={() => startNewAIGame('b')}
                      className={`min-h-[36px] rounded-lg text-xs font-medium ${
                        aiPlayerSide === 'b'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Black
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    AI Strength
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                    {(
                      [
                        { id: 1, label: 'Casual' },
                        { id: 2, label: 'Club' },
                        { id: 3, label: 'Master' },
                      ] as const
                    ).map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setAiStrength(lvl.id)}
                        className={`min-h-[36px] rounded-lg text-xs font-medium ${
                          aiStrength === lvl.id
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500'
                        }`}
                      >
                        {lvl.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 min-h-[120px] max-h-[220px] overflow-y-auto">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">Game Notation</p>
                {aiMoves.length === 0 ? (
                  <p className="text-xs text-slate-400">Make your opening move on the board.</p>
                ) : (
                  <p className="font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                    {aiMoves
                      .map((s, idx) => (idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ${s}` : s))
                      .join(' ')}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => startNewAIGame(aiPlayerSide)}
                className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium inline-flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                New Game
              </button>
            </div>
          )}

          {/* Session Streak Pill-Free Footer */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-amber-500" />
              Current Streak: <strong className="tabular-nums text-slate-900 dark:text-white">{sessionStreak}</strong>
            </span>
            <span className="tabular-nums">
              {sessionCorrect} / {sessionCorrect + sessionMistakes} first-try
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
