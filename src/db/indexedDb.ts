import { AppSettings, DailyStat, Folder, Repertoire } from '../types/chess';
import {
  createEmptyRepertoire,
  generateId,
  importPGNIntoRepertoire,
  updateNodeDetails,
} from '../utils/repertoireTree';

const DB_NAME = 'ChessRepertoireMasterDB';
const DB_VERSION = 1;

const STORES = {
  REPERTOIRES: 'repertoires',
  FOLDERS: 'folders',
  DAILY_STATS: 'dailyStats',
  META: 'meta',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  boardTheme: 'emerald',
  soundEnabled: true,
  showCoordinates: true,
  showLegalMoves: true,
  playerName: 'Club Player',
  aiStrength: 2,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.REPERTOIRES)) {
        db.createObjectStore(STORES.REPERTOIRES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.FOLDERS)) {
        db.createObjectStore(STORES.FOLDERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.DAILY_STATS)) {
        db.createObjectStore(STORES.DAILY_STATS, { keyPath: 'date' });
      }
      if (!db.objectStoreNames.contains(STORES.META)) {
        db.createObjectStore(STORES.META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function promisifyReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function buildStarterData(): { folders: Folder[]; repertoires: Repertoire[] } {
  const now = Date.now();
  const whiteFolder: Folder = {
    id: generateId('fld'),
    name: '1. e4 White Arsenal',
    color: '#10b981',
    createdAt: now,
  };
  const blackFolder: Folder = {
    id: generateId('fld'),
    name: 'Black Defenses',
    color: '#3b82f6',
    createdAt: now,
  };

  // Starter White Repertoire: Italian & Scotch
  let whiteRep = createEmptyRepertoire({
    name: 'Italian Game & Scotch System',
    description: 'Active classical 1. e4 repertoire with Giuoco Piano mainlines and Evans/Scotch options.',
    side: 'w',
    color: '#10b981',
    folderId: whiteFolder.id,
  });

  const whitePgn = `[Event "Italian Game Starter"]
1. e4 e5 {Solid symmetrical response from Black.} 2. Nf3 Nc6 3. Bc4 Bc5 (3... Nf6 {Two Knights Defense} 4. d3 Be7 5. O-O O-O 6. Re1 d6 7. c3) 4. c3 Nf6 5. d3 d6 (5... a6 {Immediate retreat option} 6. O-O Ba7 7. Re1 d6 8. Bb3) 6. O-O O-O 7. Re1 a6 8. Bb3 Ba7 9. Nbd2! {Prepares Nf1-g3 while keeping tension.}`;

  whiteRep = importPGNIntoRepertoire(whitePgn, whiteRep).repertoire;
  // Add an arrow on 4. c3 to illustrate center prep
  const c3Node = Object.values(whiteRep.nodes).find((n) => n.san === 'c3');
  if (c3Node) {
    whiteRep = updateNodeDetails(whiteRep, c3Node.id, {
      comment: 'Prepares a slow d4 push and creates the b3 retreat square for the bishop.',
      arrows: [{ from: 'd2', to: 'd4', color: 'emerald' }, { from: 'c4', to: 'b3', color: 'sky' }],
    });
  }

  // Starter Black Repertoire: Caro-Kann & Slav
  let blackRep = createEmptyRepertoire({
    name: 'Caro-Kann Defense',
    description: 'Dependable counterattacking repertoire against 1. e4 featuring Classical and Advance lines.',
    side: 'b',
    color: '#3b82f6',
    folderId: blackFolder.id,
  });

  const blackPgn = `[Event "Caro-Kann Starter"]
1. e4 c6 {Prepares ...d5 without blocking the c8 bishop.} 2. d4 d5 3. Nc3 (3. e5 {Advance Variation} Bf5 4. Nf3 e6 5. Be2 c5 6. Be3 Qb6) (3. exd5 {Exchange Variation} cxd5 4. Bd3 Nc6 5. c3 Nf6 6. Bf4 Bg4) 3... dxe4 4. Nxe4 Bf5 5. Ng3 Bg6 6. h4 h6 7. Nf3 Nd7 8. h5 Bh7`;

  blackRep = importPGNIntoRepertoire(blackPgn, blackRep).repertoire;

  return {
    folders: [whiteFolder, blackFolder],
    repertoires: [whiteRep, blackRep],
  };
}

export async function initializeDatabase(): Promise<{
  repertoires: Repertoire[];
  folders: Folder[];
  dailyStats: DailyStat[];
  settings: AppSettings;
}> {
  const db = await openDb();
  const tx = db.transaction(
    [STORES.REPERTOIRES, STORES.FOLDERS, STORES.DAILY_STATS, STORES.META],
    'readonly'
  );

  const [repertoires, folders, dailyStats, seededMeta, settingsMeta] = await Promise.all([
    promisifyReq<Repertoire[]>(tx.objectStore(STORES.REPERTOIRES).getAll()),
    promisifyReq<Folder[]>(tx.objectStore(STORES.FOLDERS).getAll()),
    promisifyReq<DailyStat[]>(tx.objectStore(STORES.DAILY_STATS).getAll()),
    promisifyReq<{ key: string; value: unknown } | undefined>(tx.objectStore(STORES.META).get('seeded')),
    promisifyReq<{ key: string; value: AppSettings } | undefined>(tx.objectStore(STORES.META).get('settings')),
  ]);

  if (!seededMeta && repertoires.length === 0) {
    const starter = buildStarterData();
    const writeTx = db.transaction(
      [STORES.REPERTOIRES, STORES.FOLDERS, STORES.META],
      'readwrite'
    );
    for (const f of starter.folders) writeTx.objectStore(STORES.FOLDERS).put(f);
    for (const r of starter.repertoires) writeTx.objectStore(STORES.REPERTOIRES).put(r);
    writeTx.objectStore(STORES.META).put({ key: 'seeded', value: true });
    writeTx.objectStore(STORES.META).put({ key: 'settings', value: DEFAULT_SETTINGS });
    await new Promise<void>((res, rej) => {
      writeTx.oncomplete = () => res();
      writeTx.onerror = () => rej(writeTx.error);
    });

    return {
      repertoires: starter.repertoires,
      folders: starter.folders,
      dailyStats,
      settings: settingsMeta?.value || DEFAULT_SETTINGS,
    };
  }

  return {
    repertoires: repertoires.sort((a, b) => b.updatedAt - a.updatedAt),
    folders: folders.sort((a, b) => a.createdAt - b.createdAt),
    dailyStats: dailyStats.sort((a, b) => a.date.localeCompare(b.date)),
    settings: { ...DEFAULT_SETTINGS, ...(settingsMeta?.value || {}) },
  };
}

export async function saveRepertoireDB(repertoire: Repertoire): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.REPERTOIRES, 'readwrite');
  tx.objectStore(STORES.REPERTOIRES).put(repertoire);
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function deleteRepertoireDB(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.REPERTOIRES, 'readwrite');
  tx.objectStore(STORES.REPERTOIRES).delete(id);
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function saveFolderDB(folder: Folder): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.FOLDERS, 'readwrite');
  tx.objectStore(STORES.FOLDERS).put(folder);
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function deleteFolderDB(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.FOLDERS, 'readwrite');
  tx.objectStore(STORES.FOLDERS).delete(id);
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function saveSettingsDB(settings: AppSettings): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.META, 'readwrite');
  tx.objectStore(STORES.META).put({ key: 'settings', value: settings });
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function recordDailyStatDB(delta: {
  movesReviewed?: number;
  correctCount?: number;
  incorrectCount?: number;
  practiceSeconds?: number;
}): Promise<DailyStat> {
  const db = await openDb();
  const key = getTodayKey();
  const tx = db.transaction(STORES.DAILY_STATS, 'readwrite');
  const store = tx.objectStore(STORES.DAILY_STATS);
  const existing = await promisifyReq<DailyStat | undefined>(store.get(key));

  const updated: DailyStat = {
    date: key,
    movesReviewed: (existing?.movesReviewed || 0) + (delta.movesReviewed || 0),
    correctCount: (existing?.correctCount || 0) + (delta.correctCount || 0),
    incorrectCount: (existing?.incorrectCount || 0) + (delta.incorrectCount || 0),
    practiceSeconds: (existing?.practiceSeconds || 0) + (delta.practiceSeconds || 0),
  };

  store.put(updated);
  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  return updated;
}

export async function replaceAllDataDB(payload: {
  repertoires: Repertoire[];
  folders: Folder[];
  dailyStats: DailyStat[];
  settings?: AppSettings;
}): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(
    [STORES.REPERTOIRES, STORES.FOLDERS, STORES.DAILY_STATS, STORES.META],
    'readwrite'
  );
  tx.objectStore(STORES.REPERTOIRES).clear();
  tx.objectStore(STORES.FOLDERS).clear();
  tx.objectStore(STORES.DAILY_STATS).clear();

  for (const r of payload.repertoires) tx.objectStore(STORES.REPERTOIRES).put(r);
  for (const f of payload.folders) tx.objectStore(STORES.FOLDERS).put(f);
  for (const s of payload.dailyStats) tx.objectStore(STORES.DAILY_STATS).put(s);
  tx.objectStore(STORES.META).put({ key: 'seeded', value: true });
  if (payload.settings) {
    tx.objectStore(STORES.META).put({ key: 'settings', value: payload.settings });
  }

  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
