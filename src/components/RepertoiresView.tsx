import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  Copy,
  Edit3,
  FolderPlus,
  Library,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AppSettings, ColorSide, Folder, OpeningTemplate, Repertoire } from '../types/chess';
import {
  createEmptyRepertoire,
  generateId,
  getRepertoireStats,
  importPGNIntoRepertoire,
  STANDARD_FEN,
  validateFen,
} from '../utils/repertoireTree';
import { OPENING_LIBRARY } from '../data/openingLibrary';
import { InteractiveChessboard } from './InteractiveChessboard';
import { Chess } from 'chess.js';

interface RepertoiresViewProps {
  repertoires: Repertoire[];
  folders: Folder[];
  settings: AppSettings;
  onOpenRepertoire: (id: string) => void;
  onPracticeRepertoire: (id: string) => void;
  onSaveRepertoire: (rep: Repertoire) => void;
  onDeleteRepertoire: (id: string) => void;
  onSaveFolder: (folder: Folder) => void;
  onDeleteFolder: (id: string) => void;
}

const COLOR_PALETTE = [
  '#10b981',
  '#3b82f6',
  '#f59e0b',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
];

export const RepertoiresView: React.FC<RepertoiresViewProps> = ({
  repertoires,
  folders,
  settings,
  onOpenRepertoire,
  onPracticeRepertoire,
  onSaveRepertoire,
  onDeleteRepertoire,
  onSaveFolder,
  onDeleteFolder,
}) => {
  const [subView, setSubView] = useState<'my' | 'library'>('my');
  const [sideFilter, setSideFilter] = useState<'all' | 'w' | 'b'>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit Repertoire Modal
  const [editingRep, setEditingRep] = useState<Repertoire | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formSide, setFormSide] = useState<ColorSide>('w');
  const [formColor, setFormColor] = useState(COLOR_PALETTE[0]);
  const [formFolderId, setFormFolderId] = useState<string | null>(null);
  const [formFen, setFormFen] = useState(STANDARD_FEN);
  const [formPgn, setFormPgn] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Create Folder inline modal
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderColor, setFolderColor] = useState(COLOR_PALETTE[0]);

  // Opening Library preview modal
  const [previewOpening, setPreviewOpening] = useState<OpeningTemplate | null>(null);
  const [previewTargetRepId, setPreviewTargetRepId] = useState<string>('new');
  const [libraryFeedback, setLibraryFeedback] = useState<string | null>(null);

  const filteredRepertoires = useMemo(() => {
    return repertoires.filter((r) => {
      if (sideFilter !== 'all' && r.side !== sideFilter) return false;
      if (folderFilter === 'unfiled' && r.folderId !== null) return false;
      if (folderFilter !== 'all' && folderFilter !== 'unfiled' && r.folderId !== folderFilter)
        return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !r.name.toLowerCase().includes(q) &&
          !r.description.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [repertoires, sideFilter, folderFilter, searchQuery]);

  const filteredLibrary = useMemo(() => {
    return OPENING_LIBRARY.filter((op) => {
      if (sideFilter !== 'all' && op.side !== sideFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          op.name.toLowerCase().includes(q) ||
          op.eco.toLowerCase().includes(q) ||
          op.movesPreview.toLowerCase().includes(q) ||
          op.family.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [sideFilter, searchQuery]);

  const previewFen = useMemo(() => {
    if (!previewOpening) return STANDARD_FEN;
    const chess = new Chess();
    const cleanMoves = previewOpening.movesPreview
      .replace(/\d+\.+/g, '')
      .trim()
      .split(/\s+/);
    for (const m of cleanMoves) {
      try {
        chess.move(m);
      } catch {
        break;
      }
    }
    return chess.fen();
  }, [previewOpening]);

  const openCreateModal = () => {
    setEditingRep(null);
    setFormName('');
    setFormDesc('');
    setFormSide('w');
    setFormColor(COLOR_PALETTE[0]);
    setFormFolderId(folderFilter !== 'all' && folderFilter !== 'unfiled' ? folderFilter : null);
    setFormFen(STANDARD_FEN);
    setFormPgn('');
    setFormError(null);
    setShowCreateModal(true);
  };

  const openEditModal = (rep: Repertoire) => {
    setEditingRep(rep);
    setFormName(rep.name);
    setFormDesc(rep.description);
    setFormSide(rep.side);
    setFormColor(rep.color);
    setFormFolderId(rep.folderId);
    setFormFen(rep.rootFen);
    setFormPgn('');
    setFormError(null);
    setShowCreateModal(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFormError('Please enter a repertoire name.');
      return;
    }

    if (editingRep) {
      onSaveRepertoire({
        ...editingRep,
        name: formName.trim(),
        description: formDesc.trim(),
        side: formSide,
        color: formColor,
        folderId: formFolderId,
        updatedAt: Date.now(),
      });
      setShowCreateModal(false);
      return;
    }

    const fenTrim = formFen.trim() || STANDARD_FEN;
    const fenCheck = validateFen(fenTrim);
    if (!fenCheck.valid) {
      setFormError(fenCheck.error || 'Invalid starting FEN.');
      return;
    }

    let created = createEmptyRepertoire({
      name: formName.trim(),
      description: formDesc.trim(),
      side: formSide,
      color: formColor,
      folderId: formFolderId,
      rootFen: fenTrim,
    });

    if (formPgn.trim()) {
      const imported = importPGNIntoRepertoire(formPgn, created);
      created = imported.repertoire;
    }

    onSaveRepertoire(created);
    setShowCreateModal(false);
    onOpenRepertoire(created.id);
  };

  const handleDuplicate = (rep: Repertoire) => {
    const now = Date.now();
    const copy: Repertoire = {
      ...rep,
      id: generateId('rep'),
      name: `${rep.name} (Copy)`,
      nodes: JSON.parse(JSON.stringify(rep.nodes)),
      rootChildren: [...rep.rootChildren],
      createdAt: now,
      updatedAt: now,
    };
    onSaveRepertoire(copy);
  };

  const handleAddFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) return;
    const folder: Folder = {
      id: generateId('fld'),
      name: folderName.trim(),
      color: folderColor,
      createdAt: Date.now(),
    };
    onSaveFolder(folder);
    setFolderName('');
    setShowFolderModal(false);
  };

  const handleAddTemplateToRepertoire = () => {
    if (!previewOpening) return;

    if (previewTargetRepId === 'new') {
      let rep = createEmptyRepertoire({
        name: previewOpening.name,
        description: previewOpening.description,
        side: previewOpening.side,
        color: previewOpening.side === 'w' ? '#10b981' : '#3b82f6',
      });
      const res = importPGNIntoRepertoire(previewOpening.pgn, rep);
      rep = res.repertoire;
      onSaveRepertoire(rep);
      setPreviewOpening(null);
      setSubView('my');
      onOpenRepertoire(rep.id);
      return;
    }

    const target = repertoires.find((r) => r.id === previewTargetRepId);
    if (!target) return;
    const merged = importPGNIntoRepertoire(previewOpening.pgn, target);
    onSaveRepertoire(merged.repertoire);
    setLibraryFeedback(`Added ${merged.addedMoves} moves from ${previewOpening.name} to ${target.name}.`);
    setPreviewOpening(null);
  };

  return (
    <div className="space-y-6">
      {/* Header & Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {subView === 'my' ? 'Opening Repertoires' : 'Opening Library'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {subView === 'my'
              ? 'Build, organize, and export unlimited White and Black opening lines.'
              : 'Browse classic grandmaster openings by ECO code and add lines directly to your repertoire.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 bg-slate-200/70 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSubView('my')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                subView === 'my'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5" />
              My Repertoires
            </button>
            <button
              type="button"
              onClick={() => setSubView('library')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                subView === 'library'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Library className="w-3.5 h-3.5" />
              Opening Library
            </button>
          </div>

          {subView === 'my' && (
            <>
              <button
                type="button"
                onClick={() => setShowFolderModal(true)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4" />
                New Folder
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                New Repertoire
              </button>
            </>
          )}
        </div>
      </div>

      {libraryFeedback && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-300">
          <span>{libraryFeedback}</span>
          <button type="button" onClick={() => setLibraryFeedback(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filter Row */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              subView === 'my'
                ? 'Search repertoires...'
                : 'Search by opening name, ECO code (e.g. B90), or moves...'
            }
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
        </div>

        <div className="flex items-center p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          {(
            [
              { id: 'all', label: 'All Sides' },
              { id: 'w', label: 'White' },
              { id: 'b', label: 'Black' },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSideFilter(s.id)}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                sideFilter === s.id
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Folder Filter Row (My Repertoires only) */}
      {subView === 'my' && folders.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFolderFilter('all')}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              folderFilter === 'all'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            All Folders
          </button>
          {folders.map((f) => (
            <div key={f.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => setFolderFilter(f.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-2 transition-colors ${
                  folderFilter === f.id
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: f.color }} />
                {f.name}
              </button>
              {folderFilter === f.id && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteFolder(f.id);
                    setFolderFilter('all');
                  }}
                  className="ml-1 p-1.5 text-slate-400 hover:text-rose-500"
                  title="Delete folder"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* My Repertoires Grid */}
      {subView === 'my' && (
        <>
          {filteredRepertoires.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                No matching repertoires
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Create a custom White or Black repertoire from scratch, paste a PGN, or import a grandmaster opening from the Opening Library.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium"
                >
                  Create Repertoire
                </button>
                <button
                  type="button"
                  onClick={() => setSubView('library')}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Browse Opening Library
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredRepertoires.map((rep) => {
                const st = getRepertoireStats(rep);
                const folder = folders.find((f) => f.id === rep.folderId);
                return (
                  <div
                    key={rep.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-500/40 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenRepertoire(rep.id)}
                          className="text-left group min-w-0 flex-1"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: rep.color }}
                            />
                            <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                              {rep.name}
                            </h3>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(rep)}
                            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Edit repertoire"
                            aria-label="Edit repertoire"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(rep)}
                            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Duplicate repertoire"
                            aria-label="Duplicate repertoire"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRepertoire(rep.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                            title="Delete repertoire"
                            aria-label="Delete repertoire"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {rep.side === 'w' ? 'White' : 'Black'}
                        </span>
                        {folder && (
                          <>
                            <span>·</span>
                            <span>{folder.name}</span>
                          </>
                        )}
                        <span>·</span>
                        <span className="tabular-nums">{st.variationsCount} lines</span>
                        <span>·</span>
                        <span className="tabular-nums">{st.userMoves} trainable moves</span>
                      </div>

                      {rep.description && (
                        <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                          {rep.description}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            Mastery ({st.learnedCount}/{st.userMoves} learned)
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                            {st.masteryPercent}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all"
                            style={{ width: `${st.masteryPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenRepertoire(rep.id)}
                          className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                          Open Builder
                        </button>
                        <button
                          type="button"
                          onClick={() => onPracticeRepertoire(rep.id)}
                          disabled={st.userMoves === 0}
                          className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Train{st.dueCount > 0 ? ` (${st.dueCount})` : ''}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Opening Library Grid */}
      {subView === 'library' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredLibrary.map((op) => (
            <div
              key={op.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {op.eco}
                  </span>
                  <span>·</span>
                  <span>{op.side === 'w' ? 'White Opening' : 'Black Defense'}</span>
                  <span>·</span>
                  <span>{op.family}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {op.name}
                </h3>
                <p className="font-mono text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-2">
                  {op.movesPreview}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {op.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPreviewOpening(op);
                  const matching = repertoires.find((r) => r.side === op.side);
                  setPreviewTargetRepId(matching ? matching.id : 'new');
                }}
                className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity"
              >
                Inspect & Add to Repertoire
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Repertoire Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingRep ? 'Edit Repertoire' : 'Create Repertoire'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Sicilian Najdorf Repertoire"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Optional summary or goals..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Side
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setFormSide('w')}
                      className={`min-h-[38px] rounded-lg text-xs font-medium ${
                        formSide === 'w'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      White
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormSide('b')}
                      className={`min-h-[38px] rounded-lg text-xs font-medium ${
                        formSide === 'b'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Black
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Folder
                  </label>
                  <select
                    value={formFolderId || ''}
                    onChange={(e) => setFormFolderId(e.target.value || null)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">No Folder</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Color Tag
                </label>
                <div className="flex items-center gap-2.5">
                  {COLOR_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setFormColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-7 h-7 rounded-full transition-transform ${
                        formColor === c
                          ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-110'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                      aria-label={`Color ${c}`}
                    />
                  ))}
                </div>
              </div>

              {!editingRep && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Starting FEN (optional)
                    </label>
                    <input
                      type="text"
                      value={formFen}
                      onChange={(e) => setFormFen(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Import Initial PGN (optional)
                    </label>
                    <textarea
                      rows={3}
                      value={formPgn}
                      onChange={(e) => setFormPgn(e.target.value)}
                      placeholder="1. e4 c5 2. Nf3 d6..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              )}

              {formError && <p className="text-xs text-rose-500">{formError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
                >
                  {editingRep ? 'Save Changes' : 'Create Repertoire'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Folder Modal */}
      {showFolderModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">New Folder</h2>
              <button type="button" onClick={() => setShowFolderModal(false)} className="p-1.5 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddFolder} className="space-y-4">
              <input
                type="text"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="e.g. Tournament Prep 2026"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
              <div className="flex items-center gap-2">
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setFolderColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full ${
                      folderColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : 'opacity-75'
                    }`}
                  />
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFolderModal(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium"
                >
                  Create Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Opening Library Template Preview & Add Modal */}
      {previewOpening && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                  {previewOpening.eco} · {previewOpening.side === 'w' ? 'White' : 'Black'} · {previewOpening.family}
                </p>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {previewOpening.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpening(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[240px_1fr] gap-5 items-start">
              <InteractiveChessboard
                fen={previewFen}
                orientation={previewOpening.side}
                boardTheme={settings.boardTheme}
                showCoordinates={settings.showCoordinates}
                interactive={false}
              />

              <div className="space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {previewOpening.description}
                </p>
                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Key Strategic Plans
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
                    {previewOpening.keyIdeas.map((idea) => (
                      <li key={idea}>{idea}</li>
                    ))}
                  </ul>
                </div>
                <div className="pt-1">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white mb-1">
                    Included Theory Lines
                  </h4>
                  <p className="font-mono text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                    {previewOpening.pgn}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Destination Repertoire
                </label>
                <select
                  value={previewTargetRepId}
                  onChange={(e) => setPreviewTargetRepId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="new">+ Create New Repertoire from Template</option>
                  {repertoires
                    .filter((r) => r.side === previewOpening.side)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        Merge into: {r.name}
                      </option>
                    ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddTemplateToRepertoire}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium sm:mt-5 whitespace-nowrap"
              >
                Add Opening Lines
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
