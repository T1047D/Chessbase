import React, { useMemo } from 'react';
import { DailyStat, Repertoire } from '../types/chess';
import { getRepertoireStats } from '../utils/repertoireTree';
import { getTodayKey } from '../db/indexedDb';
import { Play } from 'lucide-react';

interface AnalyticsViewProps {
  repertoires: Repertoire[];
  dailyStats: DailyStat[];
  onDrillWeak: () => void;
  onOpenRepertoire: (id: string) => void;
}

export function calculateStreak(dailyStats: DailyStat[]): number {
  const activeDates = new Set(
    dailyStats.filter((d) => d.movesReviewed > 0).map((d) => d.date)
  );
  if (activeDates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  const todayKey = getTodayKey(cursor);
  if (!activeDates.has(todayKey)) {
    // Allow streak to continue if user practiced yesterday
    cursor.setDate(cursor.getDate() - 1);
  }

  while (activeDates.has(getTodayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return hrs > 0 ? `${hrs}h ${remMins}m` : `${mins}m`;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  repertoires,
  dailyStats,
  onDrillWeak,
  onOpenRepertoire,
}) => {
  const summary = useMemo(() => {
    let totalVariations = 0;
    let totalUserMoves = 0;
    let totalLearned = 0;
    let totalDue = 0;
    let masterySum = 0;

    for (const r of repertoires) {
      const st = getRepertoireStats(r);
      totalVariations += st.variationsCount;
      totalUserMoves += st.userMoves;
      totalLearned += st.learnedCount;
      totalDue += st.dueCount;
      masterySum += st.masteryPercent;
    }

    const totalReviewed = dailyStats.reduce((s, d) => s + d.movesReviewed, 0);
    const totalCorrect = dailyStats.reduce((s, d) => s + d.correctCount, 0);
    const totalSeconds = dailyStats.reduce((s, d) => s + d.practiceSeconds, 0);
    const accuracy = totalReviewed > 0 ? Math.round((totalCorrect / totalReviewed) * 100) : 0;

    return {
      totalRepertoires: repertoires.length,
      totalVariations,
      totalUserMoves,
      totalLearned,
      totalDue,
      avgMastery: repertoires.length > 0 ? Math.round(masterySum / repertoires.length) : 0,
      totalReviewed,
      accuracy,
      totalSeconds,
      streak: calculateStreak(dailyStats),
    };
  }, [repertoires, dailyStats]);

  // Last 14 days series
  const chartDays = useMemo(() => {
    const statMap = new Map(dailyStats.map((d) => [d.date, d]));
    const days: { label: string; date: string; moves: number; accuracy: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - i);
      const key = getTodayKey(dt);
      const st = statMap.get(key);
      const moves = st?.movesReviewed || 0;
      const accuracy =
        moves > 0 && st ? Math.round((st.correctCount / moves) * 100) : 0;
      days.push({
        label: dt.toLocaleDateString(undefined, { weekday: 'narrow' }),
        date: key,
        moves,
        accuracy,
      });
    }
    return days;
  }, [dailyStats]);

  const maxDailyMoves = Math.max(10, ...chartDays.map((d) => d.moves));

  // Weak variations / moves
  const weakNodes = useMemo(() => {
    const list: {
      repId: string;
      repName: string;
      side: 'w' | 'b';
      san: string;
      ply: number;
      lapses: number;
      mastery: number;
    }[] = [];

    for (const r of repertoires) {
      for (const n of Object.values(r.nodes)) {
        if (n.turn !== r.side) continue;
        if (n.srs.lapses > 0 || (n.srs.totalAttempts > 0 && n.srs.mastery < 65)) {
          list.push({
            repId: r.id,
            repName: r.name,
            side: r.side,
            san: n.san,
            ply: n.ply,
            lapses: n.srs.lapses,
            mastery: n.srs.mastery,
          });
        }
      }
    }
    return list.sort((a, b) => a.mastery - b.mastery || b.lapses - a.lapses).slice(0, 8);
  }, [repertoires]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Analytics & Progress
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track repertoire coverage, spaced repetition accuracy, and daily consistency.
          </p>
        </div>

        <button
          type="button"
          onClick={onDrillWeak}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
        >
          <Play className="w-4 h-4 fill-current" />
          Practice Due & Weak ({summary.totalDue})
        </button>
      </div>

      {/* Top KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Repertoires', value: String(summary.totalRepertoires) },
          { label: 'Opening Lines', value: String(summary.totalVariations) },
          {
            label: 'Moves Learned',
            value: `${summary.totalLearned}/${summary.totalUserMoves}`,
          },
          { label: 'Accuracy', value: `${summary.accuracy}%` },
          { label: 'Training Streak', value: `${summary.streak}d` },
          { label: 'Practice Time', value: formatDuration(summary.totalSeconds) },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* 14-Day Activity Chart & Repertoire Mastery */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Activity Bar Chart */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                14-Day Training Volume
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily moves practiced across all repertoires
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
              {summary.totalReviewed} total reviews
            </span>
          </div>

          <div className="h-44 flex items-end justify-between gap-1.5 pt-4">
            {chartDays.map((d) => {
              const pct = Math.round((d.moves / maxDailyMoves) * 100);
              return (
                <div
                  key={d.date}
                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                  title={`${d.date}: ${d.moves} moves (${d.accuracy}% accuracy)`}
                >
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {d.moves > 0 ? d.moves : ''}
                  </span>
                  <div className="w-full max-w-[26px] flex-1 flex items-end bg-slate-100 dark:bg-slate-800/70 rounded-t-md overflow-hidden">
                    <div
                      className="w-full bg-emerald-500 rounded-t-md transition-all"
                      style={{ height: `${Math.max(d.moves > 0 ? 8 : 0, pct)}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Repertoire Mastery Breakdown */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Mastery by Repertoire
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              Avg {summary.avgMastery}%
            </span>
          </div>

          {repertoires.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Create a repertoire to track mastery progress.
            </p>
          ) : (
            <div className="space-y-3.5 max-h-[220px] overflow-y-auto pr-1">
              {repertoires.map((r) => {
                const st = getRepertoireStats(r);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onOpenRepertoire(r.id)}
                    className="w-full text-left space-y-1.5 group"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-emerald-500 truncate">
                        {r.name} ({r.side === 'w' ? 'White' : 'Black'})
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0 ml-2">
                        {st.masteryPercent}% · {st.dueCount} due
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${st.masteryPercent}%`,
                          backgroundColor: r.color,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Weak Variations Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Weak Moves Requiring Review
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Moves with missed attempts or low retention score
            </p>
          </div>
          {weakNodes.length > 0 && (
            <button
              type="button"
              onClick={onDrillWeak}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Drill Weak Moves
            </button>
          )}
        </div>

        {weakNodes.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            No weak moves flagged yet. Start practicing in the Training Arena to build spaced repetition telemetry.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 font-medium">Repertoire</th>
                  <th className="py-2 pr-4 font-medium">Move</th>
                  <th className="py-2 pr-4 font-medium text-right">Lapses</th>
                  <th className="py-2 font-medium text-right">Mastery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {weakNodes.map((w, idx) => (
                  <tr key={`${w.repId}-${w.san}-${idx}`} className="h-10">
                    <td className="py-2 pr-4 text-slate-900 dark:text-slate-100 font-medium">
                      {w.repName}
                    </td>
                    <td className="py-2 pr-4 font-mono text-slate-700 dark:text-slate-300">
                      {Math.ceil(w.ply / 2)}
                      {w.side === 'w' ? '.' : '...'} {w.san}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-rose-500">
                      {w.lapses}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {w.mastery}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
