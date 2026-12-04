import React, { useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import {
  ArrowShape,
  BoardTheme,
  ColorSide,
  ShapeColor,
  SquareHighlight,
} from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const BOARD_THEMES: Record<
  BoardTheme,
  { name: string; light: string; dark: string; coordLight: string; coordDark: string }
> = {
  emerald: {
    name: 'Tournament Green',
    light: '#EEEED2',
    dark: '#4F7749',
    coordLight: '#4F7749',
    coordDark: '#EEEED2',
  },
  walnut: {
    name: 'Classic Walnut',
    light: '#F0D9B5',
    dark: '#946F51',
    coordLight: '#946F51',
    coordDark: '#F0D9B5',
  },
  slate: {
    name: 'Tournament Slate',
    light: '#E2E8F0',
    dark: '#5C728A',
    coordLight: '#5C728A',
    coordDark: '#E2E8F0',
  },
  maple: {
    name: 'Warm Maple',
    light: '#F5E6C8',
    dark: '#A67B5B',
    coordLight: '#A67B5B',
    coordDark: '#F5E6C8',
  },
};

const SHAPE_HEX: Record<ShapeColor, string> = {
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
  sky: '#0ea5e9',
};

interface InteractiveChessboardProps {
  fen: string;
  orientation?: ColorSide;
  boardTheme?: BoardTheme;
  showCoordinates?: boolean;
  showLegalMoves?: boolean;
  interactive?: boolean;
  allowedSide?: ColorSide | 'both';
  lastMove?: { from: string; to: string } | null;
  arrows?: ArrowShape[];
  highlights?: SquareHighlight[];
  hintArrow?: ArrowShape | null;
  drawMode?: 'move' | 'arrow' | 'highlight';
  drawColor?: ShapeColor;
  onMove?: (move: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }) => boolean | void;
  onToggleArrow?: (arrow: ArrowShape) => void;
  onToggleHighlight?: (highlight: SquareHighlight) => void;
  feedbackState?: 'none' | 'correct' | 'wrong';
}

export const InteractiveChessboard: React.FC<InteractiveChessboardProps> = ({
  fen,
  orientation = 'w',
  boardTheme = 'emerald',
  showCoordinates = true,
  showLegalMoves = true,
  interactive = true,
  allowedSide = 'both',
  lastMove = null,
  arrows = [],
  highlights = [],
  hintArrow = null,
  drawMode = 'move',
  drawColor = 'emerald',
  onMove,
  onToggleArrow,
  onToggleHighlight,
  feedbackState = 'none',
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string; color: ColorSide } | null>(null);

  // Dragging piece state
  const [dragState, setDragState] = useState<{
    from: string;
    piece: { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: ColorSide };
    clientX: number;
    clientY: number;
    moved: boolean;
  } | null>(null);

  // Arrow drawing state (right-click or drawMode === 'arrow')
  const [arrowStart, setArrowStart] = useState<string | null>(null);
  const [arrowPreviewEnd, setArrowPreviewEnd] = useState<string | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const themeColors = BOARD_THEMES[boardTheme] || BOARD_THEMES.emerald;
  const boardGrid = chess.board();

  const orderedRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const orderedFiles = orientation === 'w' ? FILES : [...FILES].reverse();

  const legalDestinations = useMemo(() => {
    if (!selectedSquare) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, selectedSquare]);

  const checkKingSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = boardGrid[r][c];
        if (p && p.type === 'k' && p.color === turn) {
          return `${FILES[c]}${RANKS[r]}`;
        }
      }
    }
    return null;
  }, [chess, boardGrid]);

  const getSquareFromCoords = (clientX: number, clientY: number): string | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return null;
    }
    const colIdx = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const rowIdx = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    return `${orderedFiles[colIdx]}${orderedRanks[rowIdx]}`;
  };

  const getSquareCenterPercent = (sq: string) => {
    const file = sq[0];
    const rank = sq[1];
    const colIdx = orderedFiles.indexOf(file as (typeof FILES)[number]);
    const rowIdx = orderedRanks.indexOf(rank as (typeof RANKS)[number]);
    return {
      x: (colIdx + 0.5) * 12.5,
      y: (rowIdx + 0.5) * 12.5,
    };
  };

  const attemptMove = (from: string, to: string) => {
    if (!interactive || !onMove) return false;
    if (from === to) return false;
    const legalMoves = chess.moves({ square: from as Square, verbose: true }).filter((m) => m.to === to);
    if (legalMoves.length === 0) return false;

    const isPromotion = legalMoves.some((m) => m.promotion);
    if (isPromotion) {
      setPendingPromotion({ from, to, color: chess.turn() });
      setSelectedSquare(null);
      return true;
    }

    const res = onMove({ from, to });
    setSelectedSquare(null);
    return res !== false;
  };

  const canInteractWithPiece = (pieceColor: ColorSide) => {
    if (!interactive) return false;
    if (chess.turn() !== pieceColor) return false;
    if (allowedSide !== 'both' && allowedSide !== pieceColor) return false;
    return true;
  };

  const handlePointerDown = (e: React.PointerEvent, sq: string) => {
    if (pendingPromotion) return;

    // Right-click or drawMode arrow/highlight
    if (e.button === 2 || drawMode === 'arrow' || drawMode === 'highlight') {
      e.preventDefault();
      if (drawMode === 'highlight' && e.button !== 2) {
        onToggleHighlight?.({ square: sq, color: drawColor });
        return;
      }
      setArrowStart(sq);
      setArrowPreviewEnd(sq);
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      return;
    }

    if (e.button !== 0 || !interactive) return;

    const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
    const rankIdx = RANKS.indexOf(sq[1] as (typeof RANKS)[number]);
    const piece = boardGrid[rankIdx]?.[fileIdx];

    // If a square is already selected and user taps a legal destination
    if (selectedSquare && selectedSquare !== sq && legalDestinations.has(sq)) {
      attemptMove(selectedSquare, sq);
      return;
    }

    if (piece && canInteractWithPiece(piece.color)) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setDragState({
        from: sq,
        piece: { type: piece.type, color: piece.color },
        clientX: e.clientX,
        clientY: e.clientY,
        moved: false,
      });
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (arrowStart) {
      const hoverSq = getSquareFromCoords(e.clientX, e.clientY);
      if (hoverSq) setArrowPreviewEnd(hoverSq);
      return;
    }
    if (dragState) {
      const dx = e.clientX - dragState.clientX;
      const dy = e.clientY - dragState.clientY;
      setDragState((prev) =>
        prev
          ? {
              ...prev,
              clientX: e.clientX,
              clientY: e.clientY,
              moved: prev.moved || Math.hypot(dx, dy) > 5,
            }
          : null
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (arrowStart) {
      const endSq = getSquareFromCoords(e.clientX, e.clientY) || arrowStart;
      if (endSq === arrowStart) {
        onToggleHighlight?.({ square: arrowStart, color: drawColor });
      } else {
        onToggleArrow?.({ from: arrowStart, to: endSq, color: drawColor });
      }
      setArrowStart(null);
      setArrowPreviewEnd(null);
      return;
    }

    if (dragState) {
      const targetSq = getSquareFromCoords(e.clientX, e.clientY);
      if (dragState.moved && targetSq && targetSq !== dragState.from) {
        attemptMove(dragState.from, targetSq);
      }
      setDragState(null);
    }
  };

  const allArrows = useMemo(() => {
    const list: (ArrowShape & { isHint?: boolean; isPreview?: boolean })[] = [...arrows];
    if (hintArrow) list.push({ ...hintArrow, isHint: true });
    if (arrowStart && arrowPreviewEnd && arrowStart !== arrowPreviewEnd) {
      list.push({ from: arrowStart, to: arrowPreviewEnd, color: drawColor, isPreview: true });
    }
    return list;
  }, [arrows, hintArrow, arrowStart, arrowPreviewEnd, drawColor]);

  const borderFeedbackClass =
    feedbackState === 'correct'
      ? 'ring-3 ring-emerald-500 shadow-lg shadow-emerald-500/20'
      : feedbackState === 'wrong'
      ? 'ring-3 ring-rose-500 shadow-lg shadow-rose-500/20'
      : 'ring-1 ring-slate-900/15 dark:ring-white/10';

  return (
    <div className="relative w-full aspect-square select-none">
      <div
        ref={boardRef}
        onContextMenu={(e) => e.preventDefault()}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`relative w-full h-full grid grid-cols-8 grid-rows-8 rounded-xl overflow-hidden touch-board transition-shadow duration-150 ${borderFeedbackClass}`}
      >
        {orderedRanks.map((rank, rIdx) =>
          orderedFiles.map((file, cIdx) => {
            const sq = `${file}${rank}`;
            const fileIdx = FILES.indexOf(file);
            const rankIdx = RANKS.indexOf(rank);
            const isLight = (fileIdx + rankIdx) % 2 === 0;
            const piece = boardGrid[rankIdx]?.[fileIdx];

            const isSelected = selectedSquare === sq;
            const isLastMove = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isLegalDest = showLegalMoves && legalDestinations.has(sq);
            const isCaptureDest = isLegalDest && legalDestinations.get(sq) === true;
            const isCheck = checkKingSquare === sq;
            const highlight = highlights.find((h) => h.square === sq);
            const isBeingDragged = dragState?.moved && dragState.from === sq;

            return (
              <div
                key={sq}
                onPointerDown={(e) => handlePointerDown(e, sq)}
                style={{ backgroundColor: isLight ? themeColors.light : themeColors.dark }}
                className="relative flex items-center justify-center cursor-pointer"
                data-square={sq}
              >
                {/* Last move tint */}
                {isLastMove && (
                  <div className="absolute inset-0 bg-amber-300/40 pointer-events-none" />
                )}

                {/* Selected square tint */}
                {isSelected && (
                  <div className="absolute inset-0 bg-emerald-400/45 pointer-events-none" />
                )}

                {/* User highlight overlay */}
                {highlight && (
                  <div
                    className="absolute inset-0 pointer-events-none opacity-45"
                    style={{ backgroundColor: SHAPE_HEX[highlight.color] }}
                  />
                )}

                {/* Check indicator */}
                {isCheck && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(239,68,68,0.85) 0%, rgba(239,68,68,0.25) 60%, transparent 80%)',
                    }}
                  />
                )}

                {/* Coordinates */}
                {showCoordinates && cIdx === 0 && (
                  <span
                    style={{ color: isLight ? themeColors.coordLight : themeColors.coordDark }}
                    className="absolute top-0.5 left-1 text-[10px] font-semibold leading-none pointer-events-none opacity-85 font-mono"
                  >
                    {rank}
                  </span>
                )}
                {showCoordinates && rIdx === 7 && (
                  <span
                    style={{ color: isLight ? themeColors.coordLight : themeColors.coordDark }}
                    className="absolute bottom-0.5 right-1 text-[10px] font-semibold leading-none pointer-events-none opacity-85 font-mono"
                  >
                    {file}
                  </span>
                )}

                {/* Piece */}
                {piece && !isBeingDragged && (
                  <div className="w-[86%] h-[86%] relative z-10 pointer-events-none transition-transform duration-75">
                    <ChessPieceSvg type={piece.type} color={piece.color} />
                  </div>
                )}

                {/* Legal Move Indicators */}
                {isLegalDest && !isCaptureDest && (
                  <div className="absolute z-20 w-[30%] h-[30%] rounded-full bg-slate-900/25 pointer-events-none" />
                )}
                {isLegalDest && isCaptureDest && (
                  <div className="absolute z-20 inset-[6%] rounded-full border-[4px] border-slate-900/25 pointer-events-none" />
                )}
              </div>
            );
          })
        )}

        {/* SVG Arrows Layer */}
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
        >
          <defs>
            {(['emerald', 'amber', 'rose', 'sky'] as ShapeColor[]).map((c) => (
              <marker
                key={c}
                id={`arrow-head-${c}`}
                markerWidth="4"
                markerHeight="4"
                refX="2.5"
                refY="2"
                orient="auto"
              >
                <path d="M 0 0.3 L 3.4 2 L 0 3.7 z" fill={SHAPE_HEX[c]} />
              </marker>
            ))}
          </defs>
          {allArrows.map((arr, idx) => {
            const p1 = getSquareCenterPercent(arr.from);
            const p2 = getSquareCenterPercent(arr.to);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy) || 1;
            const shorten = 2.6;
            const endX = p2.x - (dx / len) * shorten;
            const endY = p2.y - (dy / len) * shorten;

            return (
              <line
                key={`${arr.from}-${arr.to}-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={endX}
                y2={endY}
                stroke={SHAPE_HEX[arr.color]}
                strokeWidth={arr.isHint ? '2.1' : '1.75'}
                strokeLinecap="round"
                opacity={arr.isPreview ? 0.55 : 0.85}
                markerEnd={`url(#arrow-head-${arr.color})`}
              />
            );
          })}
        </svg>

        {/* Promotion Modal Overlay */}
        {pendingPromotion && (
          <div className="absolute inset-0 z-30 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-2xl">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 text-center mb-2">
                Promote pawn
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                  <button
                    key={promo}
                    type="button"
                    onClick={() => {
                      onMove?.({
                        from: pendingPromotion.from,
                        to: pendingPromotion.to,
                        promotion: promo,
                      });
                      setPendingPromotion(null);
                    }}
                    className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-500/20 flex items-center justify-center p-1.5 transition-colors"
                    aria-label={`Promote to ${promo}`}
                  >
                    <ChessPieceSvg type={promo} color={pendingPromotion.color} />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingPromotion(null)}
                className="w-full mt-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Dragged Piece */}
      {dragState && dragState.moved && boardRef.current && (
        <div
          className="fixed z-50 pointer-events-none"
          style={{
            width: boardRef.current.getBoundingClientRect().width / 8,
            height: boardRef.current.getBoundingClientRect().height / 8,
            left: dragState.clientX,
            top: dragState.clientY,
            transform: 'translate(-50%, -50%) scale(1.12)',
          }}
        >
          <ChessPieceSvg type={dragState.piece.type} color={dragState.piece.color} />
        </div>
      )}
    </div>
  );
};
