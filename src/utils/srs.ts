import { MoveNode, Repertoire, ReviewGrade, SRSData } from '../types/chess';

const DAY_MS = 24 * 60 * 60 * 1000;

export function createInitialSRS(now = Date.now()): SRSData {
  return {
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    dueAt: now,
    lastReviewedAt: null,
    totalAttempts: 0,
    correctAttempts: 0,
    mastery: 0,
  };
}

export function computeNextSRS(
  current: SRSData,
  grade: ReviewGrade,
  hadMistake: boolean,
  now = Date.now()
): SRSData {
  let { easeFactor, intervalDays, repetitions, lapses, totalAttempts, correctAttempts } = current;

  totalAttempts += 1;
  if (!hadMistake && grade !== 'again') {
    correctAttempts += 1;
  }

  const qualityMap: Record<ReviewGrade, number> = {
    again: 1,
    hard: 3,
    good: 4,
    easy: 5,
  };
  const q = qualityMap[grade];

  if (q < 3) {
    repetitions = 0;
    intervalDays = 0;
    lapses += 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  } else {
    if (repetitions === 0) {
      intervalDays = grade === 'easy' ? 3 : 1;
    } else if (repetitions === 1) {
      intervalDays = grade === 'easy' ? 7 : grade === 'hard' ? 3 : 5;
    } else {
      const mult = grade === 'hard' ? 1.2 : grade === 'easy' ? easeFactor * 1.3 : easeFactor;
      intervalDays = Math.max(1, Math.round(intervalDays * mult));
    }
    repetitions += 1;
    easeFactor = Math.max(
      1.3,
      easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
    );
  }

  const dueAt = grade === 'again' ? now + 10 * 60 * 1000 : now + intervalDays * DAY_MS;

  const accuracyRatio = totalAttempts > 0 ? correctAttempts / totalAttempts : 0;
  const repScore = Math.min(1, repetitions / 4);
  const intervalScore = Math.min(1, intervalDays / 14);
  const rawMastery =
    grade === 'again'
      ? Math.max(10, Math.round(accuracyRatio * 45))
      : Math.round((accuracyRatio * 0.45 + repScore * 0.35 + intervalScore * 0.2) * 100);

  return {
    easeFactor: Number(easeFactor.toFixed(2)),
    intervalDays,
    repetitions,
    lapses,
    dueAt,
    lastReviewedAt: now,
    totalAttempts,
    correctAttempts,
    mastery: Math.max(0, Math.min(100, rawMastery)),
  };
}

export function previewNextIntervalLabel(current: SRSData, grade: ReviewGrade): string {
  if (grade === 'again') return '10m';
  const sim = computeNextSRS(current, grade, false);
  if (sim.intervalDays <= 1) return '1d';
  if (sim.intervalDays < 30) return `${sim.intervalDays}d`;
  const months = Math.round(sim.intervalDays / 30);
  return `${months}mo`;
}

export interface TrainingItem {
  repertoireId: string;
  repertoireName: string;
  repertoireColor: string;
  side: 'w' | 'b';
  targetNodeId: string;
  targetNode: MoveNode;
  beforeFen: string;
  opponentLastMove: { from: string; to: string; san: string } | null;
  pathNodes: MoveNode[]; // All moves leading up to targetNode (exclusive)
  acceptedSiblings: string[]; // Other valid user moves from same parent if any
  isDue: boolean;
  priority: number;
}

export function buildTrainingQueue(
  repertoires: Repertoire[],
  options: {
    sideFilter: 'all' | 'w' | 'b';
    repertoireId: string | 'all';
    mode: 'due' | 'weak' | 'random' | 'all';
  },
  now = Date.now()
): TrainingItem[] {
  const items: TrainingItem[] = [];

  for (const rep of repertoires) {
    if (options.sideFilter !== 'all' && rep.side !== options.sideFilter) continue;
    if (options.repertoireId !== 'all' && rep.id !== options.repertoireId) continue;

    const visit = (nodeIds: string[], path: MoveNode[], currentFen: string) => {
      const userSideIds = nodeIds.filter((id) => rep.nodes[id]?.turn === rep.side);
      const acceptedSans = userSideIds.map((id) => rep.nodes[id].san);

      for (const id of nodeIds) {
        const node = rep.nodes[id];
        if (!node) continue;

        if (node.turn === rep.side) {
          const isDue = node.srs.dueAt <= now;
          const isWeak = node.srs.lapses > 0 || (node.srs.totalAttempts > 0 && node.srs.mastery < 60);
          const include =
            options.mode === 'due'
              ? isDue
              : options.mode === 'weak'
              ? isWeak || node.srs.repetitions === 0
              : true;

          if (include) {
            const lastNode = path.length > 0 ? path[path.length - 1] : null;
            const overdueWeight = isDue ? Math.min(500, (now - node.srs.dueAt) / (60 * 60 * 1000)) : -100;
            const weakWeight = node.srs.lapses * 35 + (100 - node.srs.mastery);
            const neverSeenWeight = node.srs.lastReviewedAt === null ? 80 : 0;

            items.push({
              repertoireId: rep.id,
              repertoireName: rep.name,
              repertoireColor: rep.color,
              side: rep.side,
              targetNodeId: node.id,
              targetNode: node,
              beforeFen: currentFen,
              opponentLastMove: lastNode ? { from: lastNode.from, to: lastNode.to, san: lastNode.san } : null,
              pathNodes: path,
              acceptedSiblings: acceptedSans,
              isDue,
              priority: overdueWeight + weakWeight + neverSeenWeight - path.length * 2,
            });
          }
        }

        visit(node.children, [...path, node], node.fen);
      }
    };

    visit(rep.rootChildren, [], rep.rootFen);
  }

  if (options.mode === 'random') {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  return items.sort((a, b) => b.priority - a.priority);
}
