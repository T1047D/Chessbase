import React, { useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  LogOut,
  Moon,
  Sun,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { AppSettings, BoardTheme, DailyStat, Folder, Repertoire } from '../types/chess';
import { BOARD_THEMES } from './InteractiveChessboard';

interface ProfileViewProps {
  user: User | null;
  authBusy: boolean;
  syncError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  settings: AppSettings;
  repertoires: Repertoire[];
  folders: Folder[];
  dailyStats: DailyStat[];
  onUpdateSettings: (next: AppSettings) => void;
  onRestoreBackup: (payload: {
    repertoires: Repertoire[];
    folders: Folder[];
    dailyStats: DailyStat[];
    settings?: AppSettings;
  }) => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  authBusy,
  syncError,
  onSignIn,
  onSignOut,
  settings,
  repertoires,
  folders,
  dailyStats,
  onUpdateSettings,
  onRestoreBackup,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  const handleExportBackup = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      repertoires,
      folders,
      dailyStats,
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chess-repertoire-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage('Portable JSON backup downloaded.');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!Array.isArray(parsed.repertoires)) {
          setBackupMessage('Invalid backup file format.');
          return;
        }
        await onRestoreBackup({
          repertoires: parsed.repertoires,
          folders: Array.isArray(parsed.folders) ? parsed.folders : [],
          dailyStats: Array.isArray(parsed.dailyStats) ? parsed.dailyStats : [],
          settings: parsed.settings,
        });
        setBackupMessage(
          `Restored ${parsed.repertoires.length} repertoires${user ? ' and synced to Firebase Cloud' : ''}.`
        );
      } catch {
        setBackupMessage('Could not parse backup JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Profile & Cloud Sync
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sync your unlimited repertoires automatically with Firebase and customize your board.
        </p>
      </div>

      {/* Firebase Cloud Sync Account Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                user && user.emailVerified
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              }`}
            >
              {user && user.emailVerified ? (
                <Cloud className="w-5 h-5" />
              ) : (
                <CloudOff className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {user && user.emailVerified
                  ? 'Firebase Cloud Sync Active'
                  : user && !user.emailVerified
                  ? 'Email Verification Pending'
                  : 'Sign in or Create Account for Cloud Sync'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {user && user.emailVerified
                  ? `Signed in as ${user.email || user.displayName}. Every move, comment, and review is saved automatically to Firestore across all your devices.`
                  : user && !user.emailVerified
                  ? `Verification email sent to ${user.email}. Verify your email to activate Firebase Cloud Sync.`
                  : 'Currently saving locally in this browser. Continue with Google or create an account with email and password to sync automatically.'}
              </p>
            </div>
          </div>

          {user ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!user.emailVerified && (
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={authBusy}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
                >
                  Verify Email
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                disabled={authBusy}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Cloud className="w-4 h-4" />
              Sign In / Create Account
            </button>
          )}
        </div>

        {syncError && (
          <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
            {syncError}
          </p>
        )}
      </section>

      {/* Player Profile & Theme */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Player Display Name
            </label>
            <input
              type="text"
              value={settings.playerName}
              onChange={(e) =>
                onUpdateSettings({ ...settings, playerName: e.target.value })
              }
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Color Theme
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
                className={`min-h-[38px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                  settings.theme === 'light'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                <Sun className="w-4 h-4" />
                Light
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
                className={`min-h-[38px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                  settings.theme === 'dark'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                <Moon className="w-4 h-4" />
                Dark
              </button>
            </div>
          </div>
        </div>

        {/* Board Themes */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Chessboard Palette
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((key) => {
              const t = BOARD_THEMES[key];
              const active = settings.boardTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, boardTheme: key })}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    active
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-2">
                    <span
                      className="w-5 h-5 rounded-md border border-black/10"
                      style={{ backgroundColor: t.light }}
                    />
                    <span
                      className="w-5 h-5 rounded-md border border-black/10"
                      style={{ backgroundColor: t.dark }}
                    />
                  </div>
                  <p className="text-xs font-medium text-slate-900 dark:text-white">
                    {t.name}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Preferences */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          {[
            {
              label: 'Move & Capture Sound Effects',
              desc: 'Synthesized wood and check audio cues',
              checked: settings.soundEnabled,
              icon: settings.soundEnabled ? Volume2 : VolumeX,
              onChange: (v: boolean) => onUpdateSettings({ ...settings, soundEnabled: v }),
            },
            {
              label: 'Show Board Coordinates',
              desc: 'Display rank numbers (1–8) and file letters (a–h)',
              checked: settings.showCoordinates,
              onChange: (v: boolean) => onUpdateSettings({ ...settings, showCoordinates: v }),
            },
            {
              label: 'Highlight Legal Destination Squares',
              desc: 'Show valid move dots when selecting a piece',
              checked: settings.showLegalMoves,
              onChange: (v: boolean) => onUpdateSettings({ ...settings, showLegalMoves: v }),
            },
          ].map((item) => (
            <label
              key={item.label}
              className="flex items-center justify-between gap-4 py-1 cursor-pointer"
            >
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {item.label}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.onChange(e.target.checked)}
                className="w-5 h-5 accent-emerald-600 rounded cursor-pointer"
              />
            </label>
          ))}
        </div>

        {/* Default AI Strength */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
            Default AI Opponent Strength
          </label>
          <div className="grid grid-cols-3 gap-2">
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
                onClick={() => onUpdateSettings({ ...settings, aiStrength: lvl.id })}
                className={`min-h-[42px] rounded-xl border text-xs font-medium transition-colors ${
                  settings.aiStrength === lvl.id
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {lvl.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Optional Portable JSON Export / Import */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Portable Export & Import
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {user
              ? `Your ${repertoires.length} repertoires and ${dailyStats.length} training days are safely stored in Firebase Cloud. Export JSON anytime if you want an offline archive.`
              : `${repertoires.length} repertoires and ${dailyStats.length} training days stored locally in IndexedDB.`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExportBackup}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-medium inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Upload className="w-4 h-4" />
            Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportBackup}
            className="hidden"
          />
        </div>

        {backupMessage && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">{backupMessage}</p>
        )}
      </section>
    </div>
  );
};
