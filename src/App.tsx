import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  Cloud,
  Crown,
  Dumbbell,
  Home,
  LogOut,
  Moon,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AppSettings,
  AppTab,
  DailyStat,
  Folder,
  Repertoire,
} from './types/chess';
import {
  DEFAULT_SETTINGS,
  deleteFolderDB,
  deleteRepertoireDB,
  getTodayKey,
  initializeDatabase,
  recordDailyStatDB,
  replaceAllDataDB,
  saveFolderDB,
  saveRepertoireDB,
  saveSettingsDB,
} from './db/indexedDb';
import {
  auth,
  signOutUser,
} from './firebase/firebaseClient';
import {
  deleteFolderCloud,
  deleteRepertoireCloud,
  migrateLocalToCloud,
  recordDailyStatCloud,
  saveFolderCloud,
  saveRepertoireCloud,
  saveSettingsCloud,
  subscribeUserCloudData,
  syncUserProfileCloud,
} from './db/cloudSync';
import { soundEngine } from './utils/sound';
import { AuthModal } from './components/AuthModal';
import { HomeView } from './components/HomeView';
import { RepertoiresView } from './components/RepertoiresView';
import { RepertoireWorkspace } from './components/RepertoireWorkspace';
import { PracticeMode, PracticeView } from './components/PracticeView';
import { AnalyticsView } from './components/AnalyticsView';
import { ProfileView } from './components/ProfileView';

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'repertoires', label: 'Repertoires', icon: BookMarked },
  { id: 'practice', label: 'Practice', icon: Dumbbell },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: UserIcon },
];

export default function App() {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [openRepertoireId, setOpenRepertoireId] = useState<string | null>(null);
  const [practiceRepId, setPracticeRepId] = useState<string | 'all'>('all');
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('srs');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [verifiedTick, setVerifiedTick] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const isCloudActive = Boolean(user && user.emailVerified);

  const [repertoires, setRepertoires] = useState<Repertoire[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyStat[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  // Track existing cloud document IDs so updates preserve createdAt
  const cloudRepIdsRef = useRef<Set<string>>(new Set());
  const cloudFolderIdsRef = useRef<Set<string>>(new Set());
  const migratedUidRef = useRef<string | null>(null);
  const localCacheRef = useRef<{
    repertoires: Repertoire[];
    folders: Folder[];
    dailyStats: DailyStat[];
    settings: AppSettings;
  }>({
    repertoires: [],
    folders: [],
    dailyStats: [],
    settings: DEFAULT_SETTINGS,
  });

  // 1. Load local IndexedDB immediately on startup (offline cache & guest data)
  useEffect(() => {
    initializeDatabase()
      .then((data) => {
        localCacheRef.current = data;
        setRepertoires(data.repertoires);
        setFolders(data.folders);
        setDailyStats(data.dailyStats);
        setSettings(data.settings);
      })
      .catch((err) => {
        console.error('Failed to initialize IndexedDB:', err);
      })
      .finally(() => setLoading(false));
  }, []);

  // 2. Listen to Firebase Authentication state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        cloudRepIdsRef.current.clear();
        cloudFolderIdsRef.current.clear();
        migratedUidRef.current = null;
      }
    });
    return unsub;
  }, []);

  // 3. When authenticated and verified, attach live Firestore listeners & auto-migrate local data if cloud is empty
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    setSyncError(null);
    syncUserProfileCloud(user).catch((err) => {
      console.error(err);
      setSyncError('Could not sync user profile to Firebase.');
    });

    const unsub = subscribeUserCloudData(user.uid, {
      onRepertoires: (cloudReps, isEmpty) => {
        if (isEmpty && migratedUidRef.current !== user.uid) {
          migratedUidRef.current = user.uid;
          const seedSource = localCacheRef.current;
          if (seedSource.repertoires.length > 0 || seedSource.folders.length > 0) {
            migrateLocalToCloud(user.uid, {
              ...seedSource,
              settings: {
                ...seedSource.settings,
                playerName:
                  seedSource.settings.playerName === 'Club Player' && user.displayName
                    ? user.displayName
                    : seedSource.settings.playerName,
              },
            }).catch((err) => {
              console.error(err);
              setSyncError('Failed to migrate local repertoires to cloud.');
            });
            return;
          }
        }
        migratedUidRef.current = user.uid;
        cloudRepIdsRef.current = new Set(cloudReps.map((r) => r.id));
        setRepertoires(cloudReps);
        localCacheRef.current.repertoires = cloudReps;
      },
      onFolders: (cloudFolders) => {
        cloudFolderIdsRef.current = new Set(cloudFolders.map((f) => f.id));
        setFolders(cloudFolders);
        localCacheRef.current.folders = cloudFolders;
      },
      onDailyStats: (cloudStats) => {
        setDailyStats(cloudStats);
        localCacheRef.current.dailyStats = cloudStats;
      },
      onSettings: (cloudSettings) => {
        if (cloudSettings) {
          setSettings(cloudSettings);
          localCacheRef.current.settings = cloudSettings;
        }
      },
      onError: (err) => {
        console.error('Firestore listener error:', err);
        setSyncError('Cloud sync connection issue. Check your connection.');
      },
    });

    return () => unsub();
  }, [authReady, user, verifiedTick]);

  // Keep HTML .dark class and audio engine synchronized
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    soundEngine.enabled = settings.soundEnabled;
  }, [settings.theme, settings.soundEnabled]);

  const handleOpenAuth = useCallback(async () => {
    setSyncError(null);
    setAuthModalOpen(true);
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutUser();
      const local = await initializeDatabase();
      localCacheRef.current = local;
      setRepertoires(local.repertoires);
      setFolders(local.folders);
      setDailyStats(local.dailyStats);
      setSettings(local.settings);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSaveRepertoire = useCallback(
    (updated: Repertoire) => {
      setRepertoires((prev) => {
        const exists = prev.some((r) => r.id === updated.id);
        const next = exists
          ? prev.map((r) => (r.id === updated.id ? updated : r))
          : [updated, ...prev];
        localCacheRef.current.repertoires = next;
        return next;
      });
      saveRepertoireDB(updated).catch(console.error);

      if (isCloudActive && user) {
        const existsInCloud = cloudRepIdsRef.current.has(updated.id);
        cloudRepIdsRef.current.add(updated.id);
        saveRepertoireCloud(user.uid, updated, existsInCloud).catch((err) => {
          console.error(err);
          setSyncError('Failed to save repertoire to Firebase.');
        });
      }
    },
    [isCloudActive, user]
  );

  const handleDeleteRepertoire = useCallback(
    (id: string) => {
      setRepertoires((prev) => {
        const next = prev.filter((r) => r.id !== id);
        localCacheRef.current.repertoires = next;
        return next;
      });
      setOpenRepertoireId((curr) => (curr === id ? null : curr));
      deleteRepertoireDB(id).catch(console.error);

      if (isCloudActive && user) {
        cloudRepIdsRef.current.delete(id);
        deleteRepertoireCloud(user.uid, id).catch(console.error);
      }
    },
    [isCloudActive, user]
  );

  const handleSaveFolder = useCallback(
    (folder: Folder) => {
      setFolders((prev) => {
        const exists = prev.some((f) => f.id === folder.id);
        const next = exists
          ? prev.map((f) => (f.id === folder.id ? folder : f))
          : [...prev, folder];
        localCacheRef.current.folders = next;
        return next;
      });
      saveFolderDB(folder).catch(console.error);

      if (isCloudActive && user) {
        const existsInCloud = cloudFolderIdsRef.current.has(folder.id);
        cloudFolderIdsRef.current.add(folder.id);
        saveFolderCloud(user.uid, folder, existsInCloud).catch(console.error);
      }
    },
    [isCloudActive, user]
  );

  const handleDeleteFolder = useCallback(
    (id: string) => {
      setFolders((prev) => {
        const next = prev.filter((f) => f.id !== id);
        localCacheRef.current.folders = next;
        return next;
      });
      setRepertoires((prev) =>
        prev.map((r) => {
          if (r.folderId !== id) return r;
          const cleared = { ...r, folderId: null };
          saveRepertoireDB(cleared).catch(console.error);
          if (isCloudActive && user) {
            saveRepertoireCloud(user.uid, cleared, cloudRepIdsRef.current.has(cleared.id)).catch(
              console.error
            );
          }
          return cleared;
        })
      );
      deleteFolderDB(id).catch(console.error);
      if (isCloudActive && user) {
        cloudFolderIdsRef.current.delete(id);
        deleteFolderCloud(user.uid, id).catch(console.error);
      }
    },
    [isCloudActive, user]
  );

  const handleUpdateSettings = useCallback(
    (next: AppSettings) => {
      setSettings(next);
      localCacheRef.current.settings = next;
      saveSettingsDB(next).catch(console.error);
      if (isCloudActive && user) {
        saveSettingsCloud(user.uid, next).catch(console.error);
      }
    },
    [isCloudActive, user]
  );

  const handleRecordPractice = useCallback(
    (delta: {
      movesReviewed?: number;
      correctCount?: number;
      incorrectCount?: number;
      practiceSeconds?: number;
    }) => {
      const todayKey = getTodayKey();
      setDailyStats((prev) => {
        const idx = prev.findIndex((d) => d.date === todayKey);
        let next: DailyStat[];
        if (idx === -1) {
          next = [
            ...prev,
            {
              date: todayKey,
              movesReviewed: delta.movesReviewed || 0,
              correctCount: delta.correctCount || 0,
              incorrectCount: delta.incorrectCount || 0,
              practiceSeconds: delta.practiceSeconds || 0,
            },
          ];
        } else {
          const cur = prev[idx];
          next = [...prev];
          next[idx] = {
            ...cur,
            movesReviewed: cur.movesReviewed + (delta.movesReviewed || 0),
            correctCount: cur.correctCount + (delta.correctCount || 0),
            incorrectCount: cur.incorrectCount + (delta.incorrectCount || 0),
            practiceSeconds: cur.practiceSeconds + (delta.practiceSeconds || 0),
          };
        }
        localCacheRef.current.dailyStats = next;
        return next;
      });
      recordDailyStatDB(delta).catch(console.error);
      if (isCloudActive && user) {
        recordDailyStatCloud(user.uid, delta).catch(console.error);
      }
    },
    [isCloudActive, user]
  );

  const handleRestoreBackup = useCallback(
    async (payload: {
      repertoires: Repertoire[];
      folders: Folder[];
      dailyStats: DailyStat[];
      settings?: AppSettings;
    }) => {
      await replaceAllDataDB(payload);
      setRepertoires(payload.repertoires);
      setFolders(payload.folders);
      setDailyStats(payload.dailyStats);
      const nextSettings = payload.settings
        ? { ...DEFAULT_SETTINGS, ...payload.settings }
        : settings;
      if (payload.settings) {
        setSettings(nextSettings);
      }
      if (isCloudActive && user) {
        await migrateLocalToCloud(user.uid, {
          repertoires: payload.repertoires,
          folders: payload.folders,
          dailyStats: payload.dailyStats,
          settings: nextSettings,
        });
      }
    },
    [isCloudActive, user, settings]
  );

  const openBuilder = (id: string) => {
    setOpenRepertoireId(id);
    setActiveTab('repertoires');
  };

  const startPractice = (repId: string | 'all', mode: PracticeMode = 'srs') => {
    setPracticeRepId(repId);
    setPracticeMode(mode);
    setOpenRepertoireId(null);
    setActiveTab('practice');
  };

  const activeRepertoire = openRepertoireId
    ? repertoires.find((r) => r.id === openRepertoireId) || null
    : null;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-2">
          <Crown className="w-8 h-8 text-emerald-500 mx-auto" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Loading your opening database...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Crown className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            Repertoire Master
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id !== 'repertoires') setOpenRepertoireId(null);
                }}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors ${
                  active
                    ? 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
          {isCloudActive && user ? (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-300 font-medium">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                  Cloud Synced
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-slate-500 hover:text-rose-500 p-1"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleOpenAuth}
              disabled={authBusy}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Cloud className="w-4 h-4" />
              {user && !user.emailVerified ? 'Verify Email' : 'Sign In / Sign Up'}
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              handleUpdateSettings({
                ...settings,
                theme: settings.theme === 'dark' ? 'light' : 'dark',
              })
            }
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between transition-colors"
          >
            <span>{settings.theme === 'dark' ? 'Dark Theme' : 'Light Theme'}</span>
            {settings.theme === 'dark' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4" />
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Header (under 52px so total sticky bars stay <= 15% mobile height) */}
        <header className="md:hidden sticky top-0 z-30 h-12 px-4 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Crown className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
              Chess Repertoire Master
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isCloudActive ? (
              <button
                type="button"
                onClick={handleOpenAuth}
                disabled={authBusy}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5" />
                {user && !user.emailVerified ? 'Verify' : 'Sign In'}
              </button>
            ) : (
              <span
                className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 px-1.5"
                title={`Synced as ${user?.email}`}
              >
                <Cloud className="w-3.5 h-3.5" />
                Synced
              </span>
            )}
            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({
                  ...settings,
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-600 dark:text-slate-300"
              aria-label="Toggle theme"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 md:pb-8">
          {/* Prompt banner when guest hasn't signed in or verified yet */}
          {authReady && !isCloudActive && activeTab === 'home' && (
            <div className="mb-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Cloud className="w-5 h-5 text-emerald-500 shrink-0" />
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  {user && !user.emailVerified
                    ? `Verify ${user.email} to activate automatic Firebase cloud sync across your devices.`
                    : 'Sign in with Google or create an account with email and password to sync your repertoires in Firebase Cloud.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenAuth}
                disabled={authBusy}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {user && !user.emailVerified ? 'Verify Email' : 'Sign In / Create Account'}
              </button>
            </div>
          )}

          {activeTab === 'home' && (
            <HomeView
              repertoires={repertoires}
              dailyStats={dailyStats}
              settings={settings}
              onStartDailyReview={() => startPractice('all', 'srs')}
              onStartAIPractice={() => startPractice('all', 'ai')}
              onOpenRepertoire={openBuilder}
              onGoToRepertoires={() => {
                setOpenRepertoireId(null);
                setActiveTab('repertoires');
              }}
            />
          )}

          {activeTab === 'repertoires' && activeRepertoire && (
            <RepertoireWorkspace
              repertoire={activeRepertoire}
              allRepertoires={repertoires}
              settings={settings}
              onUpdateRepertoire={handleSaveRepertoire}
              onBack={() => setOpenRepertoireId(null)}
              onPracticeRepertoire={(id) => startPractice(id, 'srs')}
            />
          )}

          {activeTab === 'repertoires' && !activeRepertoire && (
            <RepertoiresView
              repertoires={repertoires}
              folders={folders}
              settings={settings}
              onOpenRepertoire={openBuilder}
              onPracticeRepertoire={(id) => startPractice(id, 'srs')}
              onSaveRepertoire={handleSaveRepertoire}
              onDeleteRepertoire={handleDeleteRepertoire}
              onSaveFolder={handleSaveFolder}
              onDeleteFolder={handleDeleteFolder}
            />
          )}

          {activeTab === 'practice' && (
            <PracticeView
              repertoires={repertoires}
              settings={settings}
              initialRepertoireId={practiceRepId}
              initialMode={practiceMode}
              onUpdateRepertoire={handleSaveRepertoire}
              onRecordPractice={handleRecordPractice}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              repertoires={repertoires}
              dailyStats={dailyStats}
              onDrillWeak={() => startPractice('all', 'srs')}
              onOpenRepertoire={openBuilder}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              user={user}
              authBusy={authBusy}
              syncError={syncError}
              onSignIn={handleOpenAuth}
              onSignOut={handleSignOut}
              settings={settings}
              repertoires={repertoires}
              folders={folders}
              dailyStats={dailyStats}
              onUpdateSettings={handleUpdateSettings}
              onRestoreBackup={handleRestoreBackup}
            />
          )}
        </main>
      </div>

      <AuthModal
        open={authModalOpen}
        user={user}
        onClose={() => setAuthModalOpen(false)}
        onVerifiedRefresh={(updated) => {
          setUser(updated);
          setVerifiedTick((t) => t + 1);
        }}
      />

      {/* Mobile Bottom Tab Navigation (Home, Repertoires, Practice, Analytics, Profile) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id !== 'repertoires') setOpenRepertoireId(null);
                }}
                className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
