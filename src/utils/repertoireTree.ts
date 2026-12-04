import { Chess } from 'chess.js';
import {
  ArrowShape,
  ColorSide,
  MoveAnnotation,
  MoveNode,
  Repertoire,
  SquareHighlight,
} from '../types/chess';
import { createInitialSRS } from './srs';

export const STANDARD_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeFenPosition(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return parts.slice(0, 4).join(' ');
}

export function validateFen(fen: string): { valid: boolean; error?: string } {
  try {
    new Chess(fen);
    return { valid: true };
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : 'Invalid FEN string' };
  }
}

export function createEmptyRepertoire(params: {
  name: string;
  description?: string;
  side: ColorSide;
  color?: string;
  folderId?: string | null;
  rootFen?: string;
}): Repertoire {
  const now = Date.now();
  const rootFen = params.rootFen && validateFen(params.rootFen).valid ? params.rootFen : STANDARD_FEN;
  return {
    id: generateId('rep'),
    name: params.name.trim() || 'Untitled Repertoire',
    description: params.description?.trim() || '',
    side: params.side,
    color: params.color || (params.side === 'w' ? '#10b981' : '#3b82f6'),
    folderId: params.folderId ?? null,
    rootFen,
    rootComment: '',
    rootChildren: [],
    nodes: {},
    createdAt: now,
    updatedAt: now,
  };
}

export function getFenAtNode(repertoire: Repertoire, nodeId: string | null): string {
  if (!nodeId) return repertoire.rootFen;
  return repertoire.nodes[nodeId]?.fen || repertoire.rootFen;
}

export function getLinePathToNode(repertoire: Repertoire, nodeId: string | null): MoveNode[] {
  if (!nodeId) return [];
  const path: MoveNode[] = [];
  let curr: MoveNode | undefined = repertoire.nodes[nodeId];
  const guard = new Set<string>();
  while (curr && !guard.has(curr.id)) {
    guard.add(curr.id);
    path.unshift(curr);
    curr = curr.parentId ? repertoire.nodes[curr.parentId] : undefined;
  }
  return path;
}

export function getMainlinePath(repertoire: Repertoire, fromNodeId: string | null = null): MoveNode[] {
  const path: MoveNode[] = [];
  let children = fromNodeId
    ? repertoire.nodes[fromNodeId]?.children || []
    : repertoire.rootChildren;

  const guard = new Set<string>();
  while (children.length > 0) {
    const mainId =
      children.find((id) => repertoire.nodes[id]?.isMainline) || children[0];
    const node = repertoire.nodes[mainId];
    if (!node || guard.has(node.id)) break;
    guard.add(node.id);
    path.push(node);
    children = node.children;
  }
  return path;
}

export function addMoveToRepertoire(
  repertoire: Repertoire,
  parentNodeId: string | null,
  moveInput: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' } | string
): { repertoire: Repertoire; node: MoveNode; alreadyExisted: boolean } | null {
  const parentFen = getFenAtNode(repertoire, parentNodeId);
  const chess = new Chess(parentFen);

  let moved;
  try {
    moved = chess.move(moveInput);
  } catch {
    return null;
  }
  if (!moved) return null;

  const uci = `${moved.from}${moved.to}${moved.promotion || ''}`;
  const siblingIds = parentNodeId
    ? repertoire.nodes[parentNodeId]?.children || []
    : repertoire.rootChildren;

  // Preserve existing variation if the exact same move already exists at this branch point
  const existingId = siblingIds.find((id) => repertoire.nodes[id]?.uci === uci);
  if (existingId && repertoire.nodes[existingId]) {
    return {
      repertoire,
      node: repertoire.nodes[existingId],
      alreadyExisted: true,
    };
  }

  const parentPly = parentNodeId ? repertoire.nodes[parentNodeId]?.ply || 0 : 0;
  const newNode: MoveNode = {
    id: generateId('mv'),
    parentId: parentNodeId,
    san: moved.san,
    uci,
    from: moved.from,
    to: moved.to,
    promotion: moved.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
    fen: chess.fen(),
    ply: parentPly + 1,
    turn: moved.color,
    comment: '',
    annotation: '',
    isMainline: siblingIds.length === 0,
    arrows: [],
    highlights: [],
    children: [],
    srs: createInitialSRS(),
  };

  const nextNodes: Record<string, MoveNode> = {
    ...repertoire.nodes,
    [newNode.id]: newNode,
  };

  let nextRootChildren = repertoire.rootChildren;
  if (parentNodeId && nextNodes[parentNodeId]) {
    nextNodes[parentNodeId] = {
      ...nextNodes[parentNodeId],
      children: [...nextNodes[parentNodeId].children, newNode.id],
    };
  } else {
    nextRootChildren = [...repertoire.rootChildren, newNode.id];
  }

  return {
    repertoire: {
      ...repertoire,
      rootChildren: nextRootChildren,
      nodes: nextNodes,
      updatedAt: Date.now(),
    },
    node: newNode,
    alreadyExisted: false,
  };
}

export function deleteMoveBranch(repertoire: Repertoire, nodeId: string): Repertoire {
  const target = repertoire.nodes[nodeId];
  if (!target) return repertoire;

  const toDelete = new Set<string>();
  const collect = (id: string) => {
    if (toDelete.has(id)) return;
    toDelete.add(id);
    const node = repertoire.nodes[id];
    if (node) {
      for (const childId of node.children) collect(childId);
    }
  };
  collect(nodeId);

  const nextNodes: Record<string, MoveNode> = {};
  for (const [id, node] of Object.entries(repertoire.nodes)) {
    if (!toDelete.has(id)) {
      nextNodes[id] = node;
    }
  }

  let nextRootChildren = repertoire.rootChildren;
  if (target.parentId && nextNodes[target.parentId]) {
    const filtered = nextNodes[target.parentId].children.filter((id) => id !== nodeId);
    // Ensure remaining first child is mainline if mainline was deleted
    if (filtered.length > 0 && !filtered.some((id) => nextNodes[id]?.isMainline)) {
      const firstId = filtered[0];
      if (nextNodes[firstId]) {
        nextNodes[firstId] = { ...nextNodes[firstId], isMainline: true };
      }
    }
    nextNodes[target.parentId] = {
      ...nextNodes[target.parentId],
      children: filtered,
    };
  } else {
    nextRootChildren = repertoire.rootChildren.filter((id) => id !== nodeId);
    if (nextRootChildren.length > 0 && !nextRootChildren.some((id) => nextNodes[id]?.isMainline)) {
      const firstId = nextRootChildren[0];
      if (nextNodes[firstId]) {
        nextNodes[firstId] = { ...nextNodes[firstId], isMainline: true };
      }
    }
  }

  return {
    ...repertoire,
    rootChildren: nextRootChildren,
    nodes: nextNodes,
    updatedAt: Date.now(),
  };
}

export function promoteMoveToMainline(repertoire: Repertoire, nodeId: string): Repertoire {
  const target = repertoire.nodes[nodeId];
  if (!target) return repertoire;

  const siblings = target.parentId
    ? repertoire.nodes[target.parentId]?.children || []
    : repertoire.rootChildren;

  if (!siblings.includes(nodeId)) return repertoire;

  const reordered = [nodeId, ...siblings.filter((id) => id !== nodeId)];
  const nextNodes = { ...repertoire.nodes };

  for (const sibId of reordered) {
    if (nextNodes[sibId]) {
      nextNodes[sibId] = {
        ...nextNodes[sibId],
        isMainline: sibId === nodeId,
      };
    }
  }

  let nextRootChildren = repertoire.rootChildren;
  if (target.parentId && nextNodes[target.parentId]) {
    nextNodes[target.parentId] = {
      ...nextNodes[target.parentId],
      children: reordered,
    };
  } else {
    nextRootChildren = reordered;
  }

  return {
    ...repertoire,
    rootChildren: nextRootChildren,
    nodes: nextNodes,
    updatedAt: Date.now(),
  };
}

export function updateNodeDetails(
  repertoire: Repertoire,
  nodeId: string,
  patch: Partial<{
    comment: string;
    annotation: MoveAnnotation;
    isMainline: boolean;
    arrows: ArrowShape[];
    highlights: SquareHighlight[];
  }>
): Repertoire {
  const target = repertoire.nodes[nodeId];
  if (!target) return repertoire;

  return {
    ...repertoire,
    nodes: {
      ...repertoire.nodes,
      [nodeId]: {
        ...target,
        ...patch,
      },
    },
    updatedAt: Date.now(),
  };
}

export interface RepertoireStats {
  totalNodes: number;
  userMoves: number;
  variationsCount: number;
  dueCount: number;
  learnedCount: number;
  masteryPercent: number;
  weakCount: number;
}

export function getRepertoireStats(repertoire: Repertoire, now = Date.now()): RepertoireStats {
  const allNodes = Object.values(repertoire.nodes);
  const userNodes = allNodes.filter((n) => n.turn === repertoire.side);

  let leafCount = 0;
  for (const n of allNodes) {
    if (n.children.length === 0) leafCount += 1;
  }
  if (allNodes.length > 0 && leafCount === 0) leafCount = 1;

  const dueCount = userNodes.filter((n) => n.srs.dueAt <= now).length;
  const learnedCount = userNodes.filter((n) => n.srs.repetitions >= 1).length;
  const weakCount = userNodes.filter(
    (n) => n.srs.lapses > 0 || (n.srs.totalAttempts > 0 && n.srs.mastery < 60)
  ).length;

  const masteryPercent =
    userNodes.length > 0
      ? Math.round(userNodes.reduce((acc, n) => acc + n.srs.mastery, 0) / userNodes.length)
      : 0;

  return {
    totalNodes: allNodes.length,
    userMoves: userNodes.length,
    variationsCount: leafCount,
    dueCount,
    learnedCount,
    masteryPercent,
    weakCount,
  };
}

export interface VariationLine {
  leafId: string;
  nodes: MoveNode[];
  sanLine: string;
  mastery: number;
  dueCount: number;
  isMainline: boolean;
}

export function getAllVariations(repertoire: Repertoire, now = Date.now()): VariationLine[] {
  const lines: VariationLine[] = [];

  const walk = (ids: string[], path: MoveNode[], allMain: boolean) => {
    if (ids.length === 0 && path.length > 0) {
      const userMoves = path.filter((n) => n.turn === repertoire.side);
      const mastery =
        userMoves.length > 0
          ? Math.round(userMoves.reduce((s, n) => s + n.srs.mastery, 0) / userMoves.length)
          : 0;
      const dueCount = userMoves.filter((n) => n.srs.dueAt <= now).length;
      const sanLine = formatMoveListCompact(path, repertoire.rootFen);

      lines.push({
        leafId: path[path.length - 1].id,
        nodes: path,
        sanLine,
        mastery,
        dueCount,
        isMainline: allMain,
      });
      return;
    }

    for (let i = 0; i < ids.length; i++) {
      const node = repertoire.nodes[ids[i]];
      if (!node) continue;
      walk(node.children, [...path, node], allMain && (i === 0 || node.isMainline));
    }
  };

  walk(repertoire.rootChildren, [], true);
  return lines;
}

export function formatMoveListCompact(nodes: MoveNode[], rootFen = STANDARD_FEN): string {
  const startMoveNum = parseInt(rootFen.split(' ')[5] || '1', 10) || 1;
  const startTurn = rootFen.split(' ')[1] === 'b' ? 'b' : 'w';
  let out: string[] = [];

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const absPlyOffset = n.ply - 1 + (startTurn === 'b' ? 1 : 0);
    const moveNumber = startMoveNum + Math.floor(absPlyOffset / 2);

    if (n.turn === 'w') {
      out.push(`${moveNumber}. ${n.san}${n.annotation}`);
    } else if (i === 0) {
      out.push(`${moveNumber}... ${n.san}${n.annotation}`);
    } else {
      out.push(`${n.san}${n.annotation}`);
    }
  }
  return out.join(' ');
}

const ANNOTATION_TO_NAG: Record<MoveAnnotation, string> = {
  '': '',
  '!': '$1',
  '?': '$2',
  '!!': '$3',
  '??': '$4',
  '!?': '$5',
  '?!': '$6',
};

const NAG_TO_ANNOTATION: Record<string, MoveAnnotation> = {
  $1: '!',
  $2: '?',
  $3: '!!',
  $4: '??',
  $5: '!?',
  $6: '?!',
};

export function exportRepertoireToPGN(repertoire: Repertoire): string {
  const lines: string[] = [];
  lines.push(`[Event "${repertoire.name.replace(/"/g, "'")}"]`);
  lines.push(`[Site "Chess Repertoire Master"]`);
  lines.push(`[Side "${repertoire.side === 'w' ? 'White' : 'Black'}"]`);
  if (repertoire.rootFen !== STANDARD_FEN) {
    lines.push(`[SetUp "1"]`);
    lines.push(`[FEN "${repertoire.rootFen}"]`);
  }
  lines.push(`[Result "*"]`);
  lines.push('');

  const startMoveNum = parseInt(repertoire.rootFen.split(' ')[5] || '1', 10) || 1;
  const startTurn = repertoire.rootFen.split(' ')[1] === 'b' ? 'b' : 'w';

  const getMoveNumberLabel = (node: MoveNode, forceEllipsis: boolean) => {
    const absPly = node.ply - 1 + (startTurn === 'b' ? 1 : 0);
    const num = startMoveNum + Math.floor(absPly / 2);
    if (node.turn === 'w') return `${num}.`;
    if (forceEllipsis) return `${num}...`;
    return '';
  };

  const serializeBranch = (nodeIds: string[], isStartOfSequence: boolean): string => {
    if (nodeIds.length === 0) return '';

    const parts: string[] = [];
    const mainId = nodeIds.find((id) => repertoire.nodes[id]?.isMainline) || nodeIds[0];
    const mainNode = repertoire.nodes[mainId];
    if (!mainNode) return '';

    const altIds = nodeIds.filter((id) => id !== mainId);

    const numLabel = getMoveNumberLabel(mainNode, isStartOfSequence);
    const nag = ANNOTATION_TO_NAG[mainNode.annotation] ? ` ${ANNOTATION_TO_NAG[mainNode.annotation]}` : '';
    const comment = mainNode.comment.trim()
      ? ` {${mainNode.comment.replace(/[{}]/g, '')}}`
      : '';

    parts.push(`${numLabel ? numLabel + ' ' : ''}${mainNode.san}${nag}${comment}`);

    // Emit sibling variations right after the mainline move (standard PGN RAV)
    for (const altId of altIds) {
      const altNode = repertoire.nodes[altId];
      if (!altNode) continue;
      const altNum = getMoveNumberLabel(altNode, true);
      const altNag = ANNOTATION_TO_NAG[altNode.annotation] ? ` ${ANNOTATION_TO_NAG[altNode.annotation]}` : '';
      const altComment = altNode.comment.trim()
        ? ` {${altNode.comment.replace(/[{}]/g, '')}}`
        : '';
      const altRest = serializeBranch(altNode.children, false);
      const inner = `${altNum ? altNum + ' ' : ''}${altNode.san}${altNag}${altComment}${altRest ? ' ' + altRest : ''}`;
      parts.push(`(${inner})`);
    }

    const rest = serializeBranch(mainNode.children, altIds.length > 0 || Boolean(comment));
    if (rest) parts.push(rest);

    return parts.join(' ');
  };

  const rootText = repertoire.rootComment?.trim()
    ? `{${repertoire.rootComment.replace(/[{}]/g, '')}} `
    : '';
  const body = serializeBranch(repertoire.rootChildren, true);
  lines.push(`${rootText}${body}${body ? ' ' : ''}*`);

  return lines.join('\n');
}

type PgnToken =
  | { type: 'comment'; value: string }
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'nag'; value: string }
  | { type: 'word'; value: string };

function tokenizePgnBody(body: string): PgnToken[] {
  const tokens: PgnToken[] = [];
  let i = 0;
  const len = body.length;

  while (i < len) {
    const ch = body[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '{') {
      const end = body.indexOf('}', i + 1);
      if (end === -1) {
        tokens.push({ type: 'comment', value: body.slice(i + 1).trim() });
        break;
      }
      tokens.push({ type: 'comment', value: body.slice(i + 1, end).trim() });
      i = end + 1;
      continue;
    }
    if (ch === ';') {
      const end = body.indexOf('\n', i + 1);
      if (end === -1) break;
      tokens.push({ type: 'comment', value: body.slice(i + 1, end).trim() });
      i = end + 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'open' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'close' });
      i++;
      continue;
    }
    if (ch === '$') {
      let j = i + 1;
      while (j < len && /\d/.test(body[j])) j++;
      tokens.push({ type: 'nag', value: body.slice(i, j) });
      i = j;
      continue;
    }
    let j = i;
    while (j < len && !/[\s(){};]/.test(body[j])) j++;
    tokens.push({ type: 'word', value: body.slice(i, j) });
    i = j;
  }

  return tokens;
}

export function importPGNIntoRepertoire(
  pgnText: string,
  baseRepertoire: Repertoire
): { repertoire: Repertoire; addedMoves: number; gamesImported: number; error?: string } {
  const trimmed = pgnText.trim();
  if (!trimmed) {
    return { repertoire: baseRepertoire, addedMoves: 0, gamesImported: 0, error: 'PGN text is empty.' };
  }

  // Split multi-game PGNs safely by [Event ...] headers when preceded by blank lines or start
  const rawGames = trimmed
    .split(/\n(?=\[Event\s)/)
    .map((g) => g.trim())
    .filter(Boolean);

  let workingRep = { ...baseRepertoire };
  let totalAdded = 0;
  let gamesImported = 0;

  for (const gameStr of rawGames) {
    const headerLines: string[] = [];
    const bodyLines: string[] = [];
    let inBody = false;

    for (const line of gameStr.split(/\r?\n/)) {
      if (!inBody && /^\s*\[[A-Za-z0-9_]+\s+".*"\]\s*$/.test(line)) {
        headerLines.push(line.trim());
      } else {
        if (line.trim() !== '' || inBody) {
          inBody = true;
          bodyLines.push(line);
        }
      }
    }

    // Check for FEN header on first game if repertoire has no moves yet
    const fenHeader = headerLines.find((h) => h.startsWith('[FEN '));
    if (fenHeader && Object.keys(workingRep.nodes).length === 0) {
      const m = fenHeader.match(/\[FEN\s+"([^"]+)"\]/);
      if (m && validateFen(m[1]).valid) {
        workingRep = { ...workingRep, rootFen: m[1] };
      }
    }

    const tokens = tokenizePgnBody(bodyLines.join('\n'));
    let cursor = 0;

    const parseBranch = (startParentId: string | null) => {
      let currentParentId = startParentId;
      let prevParentId = startParentId;
      let lastCreatedNodeId: string | null = null;

      while (cursor < tokens.length) {
        const tok = tokens[cursor];

        if (tok.type === 'close') {
          cursor++;
          return;
        }

        if (tok.type === 'open') {
          cursor++;
          // RAV variation branches from the position BEFORE the last played move
          parseBranch(prevParentId);
          continue;
        }

        if (tok.type === 'comment') {
          cursor++;
          if (lastCreatedNodeId && workingRep.nodes[lastCreatedNodeId]) {
            const existingComment = workingRep.nodes[lastCreatedNodeId].comment;
            const merged = existingComment
              ? existingComment.includes(tok.value)
                ? existingComment
                : `${existingComment}\n${tok.value}`
              : tok.value;
            workingRep = updateNodeDetails(workingRep, lastCreatedNodeId, { comment: merged });
          } else if (currentParentId === null && !workingRep.rootComment) {
            workingRep = { ...workingRep, rootComment: tok.value };
          }
          continue;
        }

        if (tok.type === 'nag') {
          cursor++;
          const ann = NAG_TO_ANNOTATION[tok.value];
          if (ann && lastCreatedNodeId) {
            workingRep = updateNodeDetails(workingRep, lastCreatedNodeId, { annotation: ann });
          }
          continue;
        }

        if (tok.type === 'word') {
          cursor++;
          const w = tok.value;
          // Skip result markers and pure move numbers like "1." or "12..."
          if (
            w === '*' ||
            w === '1-0' ||
            w === '0-1' ||
            w === '1/2-1/2' ||
            /^\d+\.+$/.test(w)
          ) {
            continue;
          }

          // Strip leading move number attached to SAN like "1.e4" or "1...c5"
          let cleanSan = w.replace(/^\d+\.+/, '');
          let inlineAnn: MoveAnnotation = '';
          const annMatch = cleanSan.match(/(!!|\?\?|!\?|\?!|!|\?)$/);
          if (annMatch) {
            inlineAnn = annMatch[1] as MoveAnnotation;
            cleanSan = cleanSan.slice(0, -inlineAnn.length);
          }

          if (!cleanSan) continue;

          const res = addMoveToRepertoire(workingRep, currentParentId, cleanSan);
          if (res) {
            workingRep = res.repertoire;
            if (!res.alreadyExisted) totalAdded += 1;
            prevParentId = currentParentId;
            currentParentId = res.node.id;
            lastCreatedNodeId = res.node.id;
            if (inlineAnn) {
              workingRep = updateNodeDetails(workingRep, res.node.id, { annotation: inlineAnn });
            }
          }
        }
      }
    };

    parseBranch(null);
    gamesImported += 1;
  }

  return {
    repertoire: workingRep,
    addedMoves: totalAdded,
    gamesImported,
  };
}
