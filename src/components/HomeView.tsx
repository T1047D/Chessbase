import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Flame,
  Layers,
  Play,
  Plus,
  Target,
} from 'lucide-react';
import { AppSettings, DailyStat, Repertoire } from '../types/chess';
import { getRepertoireStats } from '../utils/repertoireTree';
import { calculateStreak } from './AnalyticsView';

interface HomeViewProps {
  repertoires: Repertoire[];
  dailyStats: DailyStat[];
  settings: AppSettings;
  onStartDailyReview: () => void;
  onStartAIPractice: () => void;
  onOpenRepertoire: (id: string) => void;
  onGoToRepertoires: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  repertoires,
  dailyStats,
  settings,
  onStartDailyReview,
  onStartAIPractice,
  onOpenRepertoire,
  onGoToRepertoires,
}) => {
  const overview = useMemo(() => {
    let totalDue = 0;
    let totalMoves = 0;
    let totalLearned = 0;
    let totalVariations = 0;
    let masterySum = 0;

    for (const r of repertoires) {
      const st = getRepertoireStats(r);
      totalDue += st.dueCount;
      totalMoves += st.userMoves;
      totalLearned += st.learnedCount;
      totalVariations += st.variationsCount;
      masterySum += st.masteryPercent;
    }

    const totalReviewed = dailyStats.reduce((s, d) => s + d.movesReviewed, 0);
    const totalCorrect = dailyStats.reduce((s, d) => s + d.correctCount, 0);

    return {
      totalDue,
      totalMoves,
      totalLearned,
      totalVariations,
      avgMastery: repertoires.length > 0 ? Math.round(masterySum / repertoires.length) : 0,
      accuracy: totalReviewed > 0 ? Math.round((totalCorrect / totalReviewed) * 100) : 0,
      streak: calculateStreak(dailyStats),
    };
  }, [repertoires, dailyStats]);

  const whiteReps = repertoires.filter((r) => r.side === 'w');
  const blackReps = repertoires.filter((r) => r.side === 'b');

  return (
    <div className="space-y-6">
      {/* Hero Focus Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            Welcome back, {settings.playerName}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
            {overview.totalDue > 0
              ? `${overview.totalDue} repertoire moves ready for spaced repetition`
              : 'Your opening repertoire is caught up'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Build unlimited White and Black opening trees, annotate key ideas with arrows, and drill complete lines against the local chess engine.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onStartDailyReview}
            className="min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            {overview.totalDue > 0 ? 'Start Due Review' : 'Practice Lines'}
          </button>
          <button
            type="button"
            onClick={onStartAIPractice}
            className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Bot className="w-4 h-4" />
            Play vs AI
          </button>
        </div>
      </section>

      {/* 4-Column Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Due Moves</span>
            <Target className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-2">
            {overview.totalDue}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Total Lines</span>
            <Layers className="w-4 h-4 text-sky-500" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-2">
            {overview.totalVariations}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Average Mastery</span>
            <BookOpen className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-2">
            {overview.avgMastery}%
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Daily Streak</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-2">
            {overview.streak}d
          </p>
        </div>
      </section>

      {/* White & Black Repertoires Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[
          { title: 'White Repertoires', list: whiteReps, side: 'White' },
          { title: 'Black Repertoires', list: blackReps, side: 'Black' },
        ].map((group) => (
          <div
            key={group.title}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {group.title} ({group.list.length})
              </h2>
              <button
                type="button"
                onClick={onGoToRepertoires}
                className="text-xs font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                Manage
              </button>
            </div>

            {group.list.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                No {group.side} repertoires yet. Add one or import from the Opening Library.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {group.list.slice(0, 4).map((rep) => {
                  const st = getRepertoireStats(rep);
                  return (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => onOpenRepertoire(rep.id)}
                      className="w-full py-3.5 flex items-center justify-between gap-3 text-left group hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-xl transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: rep.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-emerald-500 truncate">
                            {rep.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {st.variationsCount} lines · {st.dueCount} due · {st.masteryPercent}% mastery
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
};
