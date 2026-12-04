import React from 'react';
import { MessageSquare } from 'lucide-react';
import { MoveNode, Repertoire } from '../types/chess';

interface VariationTreeViewProps {
  repertoire: Repertoire;
  activeNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
}

export const VariationTreeView: React.FC<VariationTreeViewProps> = ({
  repertoire,
  activeNodeId,
  onSelectNode,
}) => {
  const startMoveNum = parseInt(repertoire.rootFen.split(' ')[5] || '1', 10) || 1;
  const startTurn = repertoire.rootFen.split(' ')[1] === 'b' ? 'b' : 'w';

  const getMoveNumberLabel = (node: MoveNode, forceEllipsis: boolean) => {
    const absPly = node.ply - 1 + (startTurn === 'b' ? 1 : 0);
    const num = startMoveNum + Math.floor(absPly / 2);
    if (node.turn === 'w') return `${num}.`;
    if (forceEllipsis) return `${num}...`;
    return '';
  };

  const renderMoveChip = (node: MoveNode, forceNum: boolean, isSideline: boolean) => {
    const isActive = activeNodeId === node.id;
    const label = getMoveNumberLabel(node, forceNum);
    const hasComment = node.comment.trim().length > 0;

    return (
      <button
        key={node.id}
        type="button"
        onClick={() => onSelectNode(node.id)}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-mono text-xs sm:text-[13px] transition-colors whitespace-nowrap ${
          isActive
            ? 'bg-emerald-600 text-white font-semibold shadow-sm'
            : isSideline
            ? 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            : 'text-slate-900 dark:text-slate-100 font-medium hover:bg-slate-200/70 dark:hover:bg-slate-800'
        }`}
      >
        {label && (
          <span className={isActive ? 'text-emerald-100' : 'text-slate-400 dark:text-slate-500'}>
            {label}
          </span>
        )}
        <span>
          {node.san}
          {node.annotation && (
            <span
              className={`ml-0.5 font-sans font-bold ${
                isActive
                  ? 'text-amber-200'
                  : node.annotation.includes('?')
                  ? 'text-rose-500'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {node.annotation}
            </span>
          )}
        </span>
        {hasComment && (
          <MessageSquare
            className={`w-3 h-3 ${isActive ? 'text-emerald-100' : 'text-sky-500'}`}
          />
        )}
      </button>
    );
  };

  const renderSequence = (
    nodeIds: string[],
    depth: number,
    forceNumOnFirst: boolean
  ): React.ReactNode => {
    if (nodeIds.length === 0) return null;

    const elements: React.ReactNode[] = [];
    let currentIds = nodeIds;
    let forceNum = forceNumOnFirst;
    const guard = new Set<string>();

    while (currentIds.length > 0) {
      const mainId =
        currentIds.find((id) => repertoire.nodes[id]?.isMainline) || currentIds[0];
      const mainNode = repertoire.nodes[mainId];
      if (!mainNode || guard.has(mainNode.id)) break;
      guard.add(mainNode.id);

      const altIds = currentIds.filter((id) => id !== mainId);

      elements.push(
        <React.Fragment key={mainNode.id}>
          {renderMoveChip(mainNode, forceNum, depth > 0)}
          {mainNode.comment.trim() && (
            <span className="text-xs text-slate-500 dark:text-slate-400 italic mx-1">
              {mainNode.comment.trim().slice(0, 80)}
              {mainNode.comment.trim().length > 80 ? '...' : ''}
            </span>
          )}
        </React.Fragment>
      );

      if (altIds.length > 0) {
        elements.push(
          <div
            key={`${mainNode.id}-alts`}
            className={`w-full my-1 pl-3 border-l border-slate-200 dark:border-slate-800 space-y-1`}
          >
            {altIds.map((altId) => {
              const altNode = repertoire.nodes[altId];
              if (!altNode) return null;
              return (
                <div key={altId} className="flex flex-wrap items-center gap-1 text-xs">
                  <span className="text-slate-400 font-mono">(</span>
                  {renderMoveChip(altNode, true, true)}
                  {renderSequence(altNode.children, depth + 1, false)}
                  <span className="text-slate-400 font-mono">)</span>
                </div>
              );
            })}
          </div>
        );
        forceNum = true;
      } else {
        forceNum = Boolean(mainNode.comment.trim());
      }

      currentIds = mainNode.children;
    }

    return elements;
  };

  if (repertoire.rootChildren.length === 0) {
    return (
      <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
        No moves added yet. Play a move on the board or select from the Opening Explorer to start building lines.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => onSelectNode(null)}
          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
            activeNodeId === null
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Starting Position
        </button>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Tap any move to jump or branch
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5 leading-relaxed">
        {renderSequence(repertoire.rootChildren, 0, true)}
      </div>
    </div>
  );
};
