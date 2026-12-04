import { Chess } from 'chess.js';
import { OpeningTemplate, Repertoire } from '../types/chess';
import { normalizeFenPosition } from '../utils/repertoireTree';

export const OPENING_LIBRARY: OpeningTemplate[] = [
  {
    id: 'sicilian-najdorf',
    eco: 'B90',
    name: 'Sicilian Defense: Najdorf Variation',
    side: 'b',
    family: 'Sicilian Defense',
    movesPreview: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6',
    description: 'The sharpest and most respected response to 1. e4, fighting asymmetrically for the center and queenside initiative.',
    keyIdeas: ['Control b5 square with ...a6', 'Expand on the queenside with ...b5 and ...Bb7', 'Counterattack the e4 pawn with ...Nf6 and ...e5'],
    pgn: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 (6. Bg5 e6 7. f4 Be7 8. Qf3 Qc7) (6. Be2 e5 7. Nb3 Be7 8. O-O O-O) 6... e5 7. Nb3 Be6 8. f3 Be7 9. Qd2 O-O',
  },
  {
    id: 'sicilian-dragon',
    eco: 'B70',
    name: 'Sicilian Defense: Dragon Variation',
    side: 'b',
    family: 'Sicilian Defense',
    movesPreview: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6',
    description: 'Fianchettoes the dark-squared bishop to g7 to exert razor-sharp pressure along the h8-a1 diagonal.',
    keyIdeas: ['Dominate the long dark diagonal with ...Bg7', 'Use the semi-open c-file with ...Rc8', 'Prepare the thematic ...d5 break or exchange sacrifice on c3'],
    pgn: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be3 Bg7 7. f3 O-O 8. Qd2 Nc6 9. Bc4 Bd7 10. O-O-O Rc8',
  },
  {
    id: 'sicilian-rossolimo',
    eco: 'B30',
    name: 'Sicilian Defense: Rossolimo Attack',
    side: 'w',
    family: 'Sicilian Defense',
    movesPreview: '1. e4 c5 2. Nf3 Nc6 3. Bb5',
    description: 'A strategic White weapon avoiding mainline Open Sicilian theory while damaging Black’s queenside pawn structure.',
    keyIdeas: ['Pressure c6 and consider Bxc6', 'Castle quickly and play c3 + d4', 'Control the dark squares with Re1 and d3'],
    pgn: '1. e4 c5 2. Nf3 Nc6 3. Bb5 g6 (3... e6 4. O-O Nge7 5. c3 a6 6. Ba4 b5 7. Bc2) 4. Bxc6 dxc6 5. d3 Bg7 6. h3 Nf6 7. Nc3',
  },
  {
    id: 'ruy-lopez-morphy',
    eco: 'C78',
    name: 'Ruy Lopez: Morphy Defense',
    side: 'w',
    family: 'Ruy Lopez',
    movesPreview: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O',
    description: 'Classical king’s pawn battleground creating enduring central tension and rich maneuvering middlegames.',
    keyIdeas: ['Build a strong center with c3 and d4', 'Reroute the b1 knight via d2-f1-g3', 'Maintain pressure against e5'],
    pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 (5... Nxe4 6. d4 b5 7. Bb3 d5 8. dxe5 Be6) 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3',
  },
  {
    id: 'ruy-lopez-berlin',
    eco: 'C65',
    name: 'Ruy Lopez: Berlin Defense',
    side: 'b',
    family: 'Ruy Lopez',
    movesPreview: '1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6',
    description: 'Ultra-solid grandmaster defense targeting White’s e4 pawn immediately and neutralizing early attacks.',
    keyIdeas: ['Counterattack e4 immediately', 'Trade queens in the Berlin Endgame if 4. O-O Nxe4 5. d4 Nd6', 'Use the bishop pair safely'],
    pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. O-O Nxe4 5. d4 Nd6 6. Bxc6 dxc6 7. dxe5 Nf5 8. Qxd8+ Kxd8 9. h3 Bd7',
  },
  {
    id: 'french-winawer',
    eco: 'C15',
    name: 'French Defense: Winawer Variation',
    side: 'b',
    family: 'French Defense',
    movesPreview: '1. e4 e6 2. d4 d5 3. Nc3 Bb4',
    description: 'Combative counterattack pinning the c3 knight and fighting fiercely for dark-square control.',
    keyIdeas: ['Double White’s c-pawns after ...Bxc3+', 'Attack the base of White’s pawn chain with ...c5', 'Target the weakened e4/c4 pawns'],
    pgn: '1. e4 e6 2. d4 d5 3. Nc3 Bb4 4. e5 c5 5. a3 Bxc3+ 6. bxc3 Ne7 7. Qg4 Qc7 (7... O-O 8. Bd3 Nbc6 9. Qh5 Ng6) 8. Qxg7 Rg8 9. Qxh7 cxd4',
  },
  {
    id: 'french-advance',
    eco: 'C02',
    name: 'French Defense: Advance Variation',
    side: 'w',
    family: 'French Defense',
    movesPreview: '1. e4 e6 2. d4 d5 3. e5 c5 4. c3',
    description: 'Claims space immediately in the center and locks the d4-e5 chain while defending d4 solidly.',
    keyIdeas: ['Protect the d4 outpost with c3 and Nf3', 'Develop the f1 bishop to d3 targeting h7', 'Restrain Black’s kingside counterplay'],
    pgn: '1. e4 e6 2. d4 d5 3. e5 c5 4. c3 Nc6 5. Nf3 Qb6 (5... Bd7 6. Be2 Nge7 7. Na3 cxd4 8. cxd4 Nf5) 6. a3 c4 7. Nbd2 Na5 8. Be2',
  },
  {
    id: 'caro-kann-classical',
    eco: 'B18',
    name: 'Caro-Kann Defense: Classical Variation',
    side: 'b',
    family: 'Caro-Kann Defense',
    movesPreview: '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5',
    description: 'Develops the light-squared bishop cleanly outside the pawn chain before playing ...e6.',
    keyIdeas: ['Keep a rock-solid pawn structure', 'Trade off the light-squared bishop actively', 'Challenge the center later with ...c5 or ...e5'],
    pgn: '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 5. Ng3 Bg6 6. h4 h6 7. Nf3 Nd7 8. h5 Bh7 9. Bd3 Bxd3 10. Qxd3 e6',
  },
  {
    id: 'caro-kann-advance',
    eco: 'B12',
    name: 'Caro-Kann Defense: Advance Tal Variation',
    side: 'w',
    family: 'Caro-Kann Defense',
    movesPreview: '1. e4 c6 2. d4 d5 3. e5 Bf5 4. h4',
    description: 'Energetic space-gaining approach that immediately harasses Black’s bishop on f5.',
    keyIdeas: ['Clamp down on kingside space with h4-h5', 'Develop aggressively with Bd3 and Nf3', 'Attack f7 and target the kingside'],
    pgn: '1. e4 c6 2. d4 d5 3. e5 Bf5 4. h4 h5 (4... h6 5. g4 Bd7 6. h5 c5 7. c3) 5. c4 e6 6. Nc3 Ne7 7. Bg5 Qb6',
  },
  {
    id: 'queens-gambit-declined',
    eco: 'D37',
    name: "Queen's Gambit Declined: Classical",
    side: 'b',
    family: "Queen's Gambit",
    movesPreview: '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7',
    description: 'Time-tested defense maintaining a sturdy foothold on d5 while preparing solid development.',
    keyIdeas: ['Hold the d5 central anchor', 'Free the c8 bishop with ...c5 or ...e5 breaks', 'Coordinate rooks on the c- and d-files'],
    pgn: '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 Nbd7 7. Rc1 c6 (7... h6 8. Bh4 b6 9. cxd5 Nxd5) 8. Bd3 dxc4 9. Bxc4 Nd5',
  },
  {
    id: 'queens-gambit-exchange',
    eco: 'D35',
    name: "Queen's Gambit: Exchange Variation",
    side: 'w',
    family: "Queen's Gambit",
    movesPreview: '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5',
    description: 'Clarifies the central pawn structure early to launch a minority attack on the queenside or central e4 push.',
    keyIdeas: ['Execute the b4-b5 minority attack', 'Alternatively castle kingside and push f3-e4', 'Keep pressure on the c6/d5 pawns'],
    pgn: '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5 5. Bg5 Be7 6. e3 c6 7. Bd3 Nbd7 8. Qc2 O-O 9. Nf3 Re8 10. O-O Nf8',
  },
  {
    id: 'slav-defense',
    eco: 'D15',
    name: 'Slav Defense: Main Line',
    side: 'b',
    family: "Queen's Gambit",
    movesPreview: '1. d4 d5 2. c4 c6 3. Nf3 Nf6 4. Nc3 dxc4',
    description: 'Reinforces d5 without blocking the c8 bishop, combining solidity with tactical counterplay.',
    keyIdeas: ['Develop the c8 bishop to f5 or g4', 'Play ...dxc4 followed by ...b5 or ...e6', 'Contest the e4 square'],
    pgn: '1. d4 d5 2. c4 c6 3. Nf3 Nf6 4. Nc3 dxc4 5. a4 Bf5 6. e3 e6 7. Bxc4 Bb4 8. O-O O-O 9. Qe2 Bg6',
  },
  {
    id: 'kings-indian-classical',
    eco: 'E97',
    name: "King's Indian Defense: Mar del Plata",
    side: 'b',
    family: "King's Indian Defense",
    movesPreview: '1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6',
    description: 'Dynamic counterattacking system allowing White a broad center only to shatter it with ...e5 and a fierce kingside storm.',
    keyIdeas: ['Strike the center with ...e5', 'Launch a kingside pawn storm with ...f5-f4 and ...g5', 'Sacrifice on h3 when appropriate'],
    pgn: '1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Nf3 O-O 6. Be2 e5 7. O-O Nc6 8. d5 Ne7 9. Ne1 Nd7 10. Be3 f5',
  },
  {
    id: 'italian-giuoco-piano',
    eco: 'C54',
    name: 'Italian Game: Giuoco Piano',
    side: 'w',
    family: 'Italian Game',
    movesPreview: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3',
    description: 'Flexible modern treatment of the Italian focusing on piece harmony, prophylaxis with a4, and a timely d4 strike.',
    keyIdeas: ['Preserve the c4 bishop via a4 and Ba2', 'Build slowly with Nbd2-f1-g3', 'Open the center only when fully coordinated'],
    pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 (5... a6 6. O-O Ba7 7. Re1 d6 8. Bb3) 6. O-O O-O 7. Re1 a6 8. Bb3 Ba7 9. Nbd2',
  },
  {
    id: 'london-system',
    eco: 'D02',
    name: 'London System: Classical Setup',
    side: 'w',
    family: 'London System',
    movesPreview: '1. d4 d5 2. Nf3 Nf6 3. Bf4',
    description: 'Reliable, low-theory system establishing a rock-solid pyramid on c3-d4-e3 while planting the dark bishop on f4.',
    keyIdeas: ['Anchor a knight on the e5 outpost', 'Maintain the c3-d4-e3 pyramid', 'Attack on the kingside with Bd3 and Ne5'],
    pgn: '1. d4 d5 2. Nf3 Nf6 3. Bf4 e6 (3... c5 4. e3 Nc6 5. Nbd2 cxd4 6. exd4 Bf5) 4. e3 c5 5. c3 Nc6 6. Nbd2 Bd6 7. Bg3 O-O 8. Bd3',
  },
  {
    id: 'nimzo-indian',
    eco: 'E32',
    name: 'Nimzo-Indian Defense: Classical',
    side: 'b',
    family: 'Nimzo-Indian Defense',
    movesPreview: '1. d4 Nf6 2. c4 e6 3. Nc3 Bb4',
    description: 'Fights immediately for the e4 square using piece play and flexible pawn breaks rather than early central occupation.',
    keyIdeas: ['Control e4 with ...Bb4 and ...Ne4', 'Strike White’s center with ...c5 or ...d5', 'Exploit doubled c-pawns when White allows Bxc3+'],
    pgn: '1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. Qc2 O-O (4... d5 5. cxd5 exd5 6. Bg5 h6) 5. a3 Bxc3+ 6. Qxc3 b6 7. Bg5 Bb7 8. e3 d6',
  },
  {
    id: 'catalan-open',
    eco: 'E04',
    name: 'Catalan Opening: Open Variation',
    side: 'w',
    family: 'Catalan Opening',
    movesPreview: '1. d4 Nf6 2. c4 e6 3. g3 d5 4. Bg2 dxc4',
    description: 'Combines Queen’s Gambit pressure with a razor-sharp kingside fianchetto dominating the long h1-a8 diagonal.',
    keyIdeas: ['Pressure Black’s queenside via the g2 bishop', 'Recapture c4 with Qc2 or Qa4+', 'Play e4 whenever Black leaves the center'],
    pgn: '1. d4 Nf6 2. c4 e6 3. g3 d5 4. Bg2 dxc4 5. Nf3 Be7 (5... a6 6. O-O b5 7. Ne5 Nd5 8. a4 Bb7) 6. O-O O-O 7. Qc2 a6 8. Qxc4 b5 9. Qc2 Bb7',
  },
  {
    id: 'scotch-game',
    eco: 'C45',
    name: 'Scotch Game: Classical',
    side: 'w',
    family: 'Scotch Game',
    movesPreview: '1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4',
    description: 'Opens the center on move three for fast development, open lines, and active piece play.',
    keyIdeas: ['Seize central space early', 'Challenge Black’s queen or bishop after 4...Bc5 or 4...Nf6', 'Castle queenside in sharp lines'],
    pgn: '1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Bc5 (4... Nf6 5. Nxc6 bxc6 6. e5 Qe7 7. Qe2 Nd5) 5. Be3 Qf6 6. c3 Nge7 7. Bc4 Ne5 8. Be2',
  },
  {
    id: 'scandinavian-qa5',
    eco: 'B01',
    name: 'Scandinavian Defense: Main Line',
    side: 'b',
    family: 'Scandinavian Defense',
    movesPreview: '1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5',
    description: 'Forces immediate central clarity on move one and sets up a resilient Caro-Kann-like pawn chain with active minor pieces.',
    keyIdeas: ['Keep the queen active via ...Qa5-c7', 'Develop the c8 bishop before playing ...e6', 'Castle queenside or kingside safely'],
    pgn: '1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5 4. d4 Nf6 5. Nf3 Bf5 (5... c6 6. Bc4 Bf5 7. Bd2 e6) 6. Bc4 e6 7. Bd2 c6 8. Qe2 Bb4',
  },
  {
    id: 'grunfeld-exchange',
    eco: 'D85',
    name: 'Grünfeld Defense: Exchange Variation',
    side: 'b',
    family: 'Grünfeld Defense',
    movesPreview: '1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. cxd5 Nxd5',
    description: 'Hypermodern counterattack inviting a big White pawn center so Black can bombard it with pieces and ...c5.',
    keyIdeas: ['Target d4 relentlessly with ...Bg7, ...c5, and ...Nc6', 'Create a queenside pawn majority', 'Activate rooks on the c- and d-files'],
    pgn: '1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. cxd5 Nxd5 5. e4 Nxc3 6. bxc3 Bg7 7. Bc4 c5 8. Ne2 Nc6 9. Be3 O-O 10. O-O Bg4',
  },
];

export interface ExplorerMoveCandidate {
  san: string;
  uci: string;
  from: string;
  to: string;
  inUserRepertoire: boolean;
  repertoireNames: string[];
  masterSources: { name: string; eco: string }[];
  weight: number;
}

// Precompute position -> move index for the built-in master library
let libraryPositionIndex: Map<string, Map<string, { san: string; uci: string; from: string; to: string; sources: { name: string; eco: string }[] }>> | null = null;

function ensureLibraryIndex() {
  if (libraryPositionIndex) return libraryPositionIndex;
  libraryPositionIndex = new Map();

  for (const tpl of OPENING_LIBRARY) {
    // Parse main & simple parenthetical lines for explorer coverage
    const cleanPgn = tpl.pgn;
    const stack: Chess[] = [];
    const chess = new Chess();

    const tokens = cleanPgn
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\(/g, ' ( ')
      .replace(/\)/g, ' ) ')
      .split(/\s+/)
      .filter(Boolean);

    const fenStack: string[] = [];
    let prevFen = chess.fen();

    for (const raw of tokens) {
      if (raw === '(') {
        fenStack.push(chess.fen());
        chess.load(prevFen);
        continue;
      }
      if (raw === ')') {
        const restore = fenStack.pop();
        if (restore) chess.load(restore);
        prevFen = chess.fen();
        continue;
      }
      if (/^\d+\.+$/.test(raw) || raw === '*' || raw === '1-0' || raw === '0-1') continue;

      const san = raw.replace(/^\d+\.+/, '').replace(/[!?]+$/, '');
      if (!san) continue;

      const beforePos = normalizeFenPosition(chess.fen());
      prevFen = chess.fen();
      try {
        const mv = chess.move(san);
        if (!mv) continue;
        const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
        if (!libraryPositionIndex.has(beforePos)) {
          libraryPositionIndex.set(beforePos, new Map());
        }
        const moveMap = libraryPositionIndex.get(beforePos)!;
        const existing = moveMap.get(uci);
        if (existing) {
          if (!existing.sources.some((s) => s.eco === tpl.eco && s.name === tpl.name)) {
            existing.sources.push({ name: tpl.name, eco: tpl.eco });
          }
        } else {
          moveMap.set(uci, {
            san: mv.san,
            uci,
            from: mv.from,
            to: mv.to,
            sources: [{ name: tpl.name, eco: tpl.eco }],
          });
        }
      } catch {
        void stack;
      }
    }
  }

  return libraryPositionIndex;
}

export function getOpeningExplorerMoves(
  fen: string,
  repertoires: Repertoire[]
): ExplorerMoveCandidate[] {
  const posKey = normalizeFenPosition(fen);
  const candidates = new Map<string, ExplorerMoveCandidate>();

  // 1. Check all user repertoires for matching positions
  for (const rep of repertoires) {
    if (normalizeFenPosition(rep.rootFen) === posKey) {
      for (const cid of rep.rootChildren) {
        const node = rep.nodes[cid];
        if (!node) continue;
        const existing = candidates.get(node.uci);
        if (existing) {
          existing.inUserRepertoire = true;
          if (!existing.repertoireNames.includes(rep.name)) {
            existing.repertoireNames.push(rep.name);
          }
          existing.weight += 10;
        } else {
          candidates.set(node.uci, {
            san: node.san,
            uci: node.uci,
            from: node.from,
            to: node.to,
            inUserRepertoire: true,
            repertoireNames: [rep.name],
            masterSources: [],
            weight: 10,
          });
        }
      }
    }

    for (const node of Object.values(rep.nodes)) {
      if (normalizeFenPosition(node.fen) === posKey) {
        for (const cid of node.children) {
          const child = rep.nodes[cid];
          if (!child) continue;
          const existing = candidates.get(child.uci);
          if (existing) {
            existing.inUserRepertoire = true;
            if (!existing.repertoireNames.includes(rep.name)) {
              existing.repertoireNames.push(rep.name);
            }
            existing.weight += 10;
          } else {
            candidates.set(child.uci, {
              san: child.san,
              uci: child.uci,
              from: child.from,
              to: child.to,
              inUserRepertoire: true,
              repertoireNames: [rep.name],
              masterSources: [],
              weight: 10,
            });
          }
        }
      }
    }
  }

  // 2. Check master opening library index
  const libIndex = ensureLibraryIndex();
  const libMoves = libIndex.get(posKey);
  if (libMoves) {
    for (const [uci, info] of libMoves.entries()) {
      const existing = candidates.get(uci);
      if (existing) {
        existing.masterSources = info.sources;
        existing.weight += info.sources.length * 3;
      } else {
        candidates.set(uci, {
          san: info.san,
          uci,
          from: info.from,
          to: info.to,
          inUserRepertoire: false,
          repertoireNames: [],
          masterSources: info.sources,
          weight: info.sources.length * 3,
        });
      }
    }
  }

  return Array.from(candidates.values()).sort((a, b) => b.weight - a.weight);
}
