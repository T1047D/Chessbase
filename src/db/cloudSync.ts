import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AppSettings,
  DailyStat,
  Folder,
  MoveNode,
  Repertoire,
} from '../types/chess';
import { db, handleFirestoreError, OperationType } from '../firebase/firebaseClient';
import { DEFAULT_SETTINGS, getTodayKey } from './indexedDb';
import { STANDARD_FEN } from '../utils/repertoireTree';

function toMillis(val: unknown, fallback = Date.now()): number {
  if (typeof val === 'number') return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function sanitizeNode(node: MoveNode): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    id: node.id,
    parentId: node.parentId ?? null,
    san: node.san,
    uci: node.uci,
    from: node.from,
    to: node.to,
    fen: node.fen,
    ply: node.ply,
    turn: node.turn,
    comment: (node.comment || '').slice(0, 2000),
    annotation: node.annotation || '',
    isMainline: Boolean(node.isMainline),
    arrows: Array.isArray(node.arrows) ? node.arrows.slice(0, 30) : [],
    highlights: Array.isArray(node.highlights) ? node.highlights.slice(0, 30) : [],
    children: Array.isArray(node.children) ? node.children.slice(0, 100) : [],
    srs: {
      easeFactor: Number(node.srs?.easeFactor ?? 2.5),
      intervalDays: Number(node.srs?.intervalDays ?? 0),
      repetitions: Number(node.srs?.repetitions ?? 0),
      lapses: Number(node.srs?.lapses ?? 0),
      dueAt: Number(node.srs?.dueAt ?? Date.now()),
      lastReviewedAt: node.srs?.lastReviewedAt ?? null,
      totalAttempts: Number(node.srs?.totalAttempts ?? 0),
      correctAttempts: Number(node.srs?.correctAttempts ?? 0),
      mastery: Number(node.srs?.mastery ?? 0),
    },
  };
  if (node.promotion) {
    clean.promotion = node.promotion;
  }
  return clean;
}

function sanitizeNodesMap(nodes: Record<string, MoveNode>): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  const entries = Object.entries(nodes).slice(0, 5000);
  for (const [id, node] of entries) {
    out[id] = sanitizeNode(node);
  }
  return out;
}

function sanitizeFolderPayload(folder: Folder, uid: string) {
  return {
    id: folder.id,
    ownerId: uid,
    name: (folder.name || 'Folder').trim().slice(0, 100) || 'Folder',
    color: (folder.color || '#10b981').slice(0, 20),
  };
}

function sanitizeRepertoireFields(rep: Repertoire, uid: string) {
  return {
    id: rep.id,
    ownerId: uid,
    name: (rep.name || 'Untitled Repertoire').trim().slice(0, 140) || 'Untitled Repertoire',
    description: (rep.description || '').slice(0, 1000),
    side: rep.side === 'b' ? 'b' : 'w',
    color: (rep.color || '#10b981').slice(0, 20),
    folderId: rep.folderId || null,
    rootFen: (rep.rootFen || STANDARD_FEN).slice(0, 160),
    rootComment: (rep.rootComment || '').slice(0, 4000),
    rootChildren: Array.isArray(rep.rootChildren) ? rep.rootChildren.slice(0, 100) : [],
    nodes: sanitizeNodesMap(rep.nodes || {}),
  };
}

export async function syncUserProfileCloud(user: User): Promise<void> {
  const path = `users/${user.uid}/private/profile`;
  const ref = doc(db, 'users', user.uid, 'private', 'profile');
  const displayName = (user.displayName || 'Chess Player').trim().slice(0, 100) || 'Chess Player';
  const email = (user.email || 'user@example.com').trim().slice(0, 200);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSettingsCloud(uid: string, settings: AppSettings): Promise<void> {
  const path = `users/${uid}/settings/preferences`;
  const ref = doc(db, 'users', uid, 'settings', 'preferences');
  const payload = {
    ownerId: uid,
    theme: settings.theme === 'light' ? 'light' : 'dark',
    boardTheme: ['emerald', 'walnut', 'slate', 'maple'].includes(settings.boardTheme)
      ? settings.boardTheme
      : 'emerald',
    soundEnabled: Boolean(settings.soundEnabled),
    showCoordinates: Boolean(settings.showCoordinates),
    showLegalMoves: Boolean(settings.showLegalMoves),
    playerName: (settings.playerName || 'Club Player').trim().slice(0, 80) || 'Club Player',
    aiStrength: [1, 2, 3].includes(settings.aiStrength) ? settings.aiStrength : 2,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveFolderCloud(
  uid: string,
  folder: Folder,
  _existsInCloud?: boolean
): Promise<void> {
  const path = `users/${uid}/folders/${folder.id}`;
  const ref = doc(db, 'users', uid, 'folders', folder.id);
  const fields = sanitizeFolderPayload(folder, uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: fields.name,
        color: fields.color,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFolderCloud(uid: string, folderId: string): Promise<void> {
  const path = `users/${uid}/folders/${folderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'folders', folderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveRepertoireCloud(
  uid: string,
  rep: Repertoire,
  _existsInCloud?: boolean
): Promise<void> {
  const path = `users/${uid}/repertoires/${rep.id}`;
  const ref = doc(db, 'users', uid, 'repertoires', rep.id);
  const fields = sanitizeRepertoireFields(rep, uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: fields.name,
        description: fields.description,
        side: fields.side,
        color: fields.color,
        folderId: fields.folderId,
        rootFen: fields.rootFen,
        rootComment: fields.rootComment,
        rootChildren: fields.rootChildren,
        nodes: fields.nodes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRepertoireCloud(uid: string, repertoireId: string): Promise<void> {
  const path = `users/${uid}/repertoires/${repertoireId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'repertoires', repertoireId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordDailyStatCloud(
  uid: string,
  delta: {
    movesReviewed?: number;
    correctCount?: number;
    incorrectCount?: number;
    practiceSeconds?: number;
  }
): Promise<void> {
  const dateKey = getTodayKey();
  const path = `users/${uid}/dailyStats/${dateKey}`;
  const ref = doc(db, 'users', uid, 'dailyStats', dateKey);

  try {
    const snap = await getDoc(ref);
    const prev = snap.exists() ? snap.data() : null;
    const movesReviewed = Math.min(100000, Math.max(0, Number(prev?.movesReviewed || 0) + (delta.movesReviewed || 0)));
    const correctCount = Math.min(100000, Math.max(0, Number(prev?.correctCount || 0) + (delta.correctCount || 0)));
    const incorrectCount = Math.min(100000, Math.max(0, Number(prev?.incorrectCount || 0) + (delta.incorrectCount || 0)));
    const practiceSeconds = Math.min(864000, Math.max(0, Number(prev?.practiceSeconds || 0) + (delta.practiceSeconds || 0)));

    await setDoc(ref, {
      date: dateKey,
      ownerId: uid,
      movesReviewed,
      correctCount,
      incorrectCount,
      practiceSeconds,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function migrateLocalToCloud(
  uid: string,
  localData: {
    repertoires: Repertoire[];
    folders: Folder[];
    dailyStats: DailyStat[];
    settings: AppSettings;
  }
): Promise<void> {
  const batch = writeBatch(db);

  for (const folder of localData.folders) {
    const ref = doc(db, 'users', uid, 'folders', folder.id);
    batch.set(ref, {
      ...sanitizeFolderPayload(folder, uid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const rep of localData.repertoires) {
    const ref = doc(db, 'users', uid, 'repertoires', rep.id);
    batch.set(ref, {
      ...sanitizeRepertoireFields(rep, uid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const st of localData.dailyStats) {
    const ref = doc(db, 'users', uid, 'dailyStats', st.date);
    batch.set(ref, {
      date: st.date,
      ownerId: uid,
      movesReviewed: Math.min(100000, Math.max(0, st.movesReviewed)),
      correctCount: Math.min(100000, Math.max(0, st.correctCount)),
      incorrectCount: Math.min(100000, Math.max(0, st.incorrectCount)),
      practiceSeconds: Math.min(864000, Math.max(0, st.practiceSeconds)),
      updatedAt: serverTimestamp(),
    });
  }

  const settingsRef = doc(db, 'users', uid, 'settings', 'preferences');
  batch.set(settingsRef, {
    ownerId: uid,
    theme: localData.settings.theme === 'light' ? 'light' : 'dark',
    boardTheme: localData.settings.boardTheme || 'emerald',
    soundEnabled: Boolean(localData.settings.soundEnabled),
    showCoordinates: Boolean(localData.settings.showCoordinates),
    showLegalMoves: Boolean(localData.settings.showLegalMoves),
    playerName: (localData.settings.playerName || 'Club Player').trim().slice(0, 80) || 'Club Player',
    aiStrength: [1, 2, 3].includes(localData.settings.aiStrength) ? localData.settings.aiStrength : 2,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export function subscribeUserCloudData(
  uid: string,
  callbacks: {
    onRepertoires: (reps: Repertoire[], fromSnapshotEmpty: boolean) => void;
    onFolders: (folders: Folder[]) => void;
    onDailyStats: (stats: DailyStat[]) => void;
    onSettings: (settings: AppSettings | null) => void;
    onError: (err: Error) => void;
  }
): Unsubscribe {
  const repsPath = `users/${uid}/repertoires`;
  const foldersPath = `users/${uid}/folders`;
  const statsPath = `users/${uid}/dailyStats`;
  const settingsPath = `users/${uid}/settings/preferences`;

  const unsubReps = onSnapshot(
    query(collection(db, 'users', uid, 'repertoires'), where('ownerId', '==', uid)),
    (snap) => {
      const list: Repertoire[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          name: data.name || 'Untitled Repertoire',
          description: data.description || '',
          side: data.side === 'b' ? 'b' : 'w',
          color: data.color || '#10b981',
          folderId: data.folderId ?? null,
          rootFen: data.rootFen || STANDARD_FEN,
          rootComment: data.rootComment || '',
          rootChildren: Array.isArray(data.rootChildren) ? data.rootChildren : [],
          nodes: (data.nodes || {}) as Record<string, MoveNode>,
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAt - a.updatedAt);
      callbacks.onRepertoires(list, snap.empty);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, repsPath);
      } catch (e) {
        callbacks.onError(e as Error);
      }
    }
  );

  const unsubFolders = onSnapshot(
    query(collection(db, 'users', uid, 'folders'), where('ownerId', '==', uid)),
    (snap) => {
      const list: Folder[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          name: data.name || 'Folder',
          color: data.color || '#10b981',
          createdAt: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => a.createdAt - b.createdAt);
      callbacks.onFolders(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, foldersPath);
      } catch (e) {
        callbacks.onError(e as Error);
      }
    }
  );

  const unsubStats = onSnapshot(
    query(collection(db, 'users', uid, 'dailyStats'), where('ownerId', '==', uid)),
    (snap) => {
      const list: DailyStat[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          date: data.date || d.id,
          movesReviewed: Number(data.movesReviewed || 0),
          correctCount: Number(data.correctCount || 0),
          incorrectCount: Number(data.incorrectCount || 0),
          practiceSeconds: Number(data.practiceSeconds || 0),
        };
      });
      list.sort((a, b) => a.date.localeCompare(b.date));
      callbacks.onDailyStats(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, statsPath);
      } catch (e) {
        callbacks.onError(e as Error);
      }
    }
  );

  const unsubSettings = onSnapshot(
    doc(db, 'users', uid, 'settings', 'preferences'),
    (snap) => {
      if (!snap.exists()) {
        callbacks.onSettings(null);
        return;
      }
      const data = snap.data();
      callbacks.onSettings({
        ...DEFAULT_SETTINGS,
        theme: data.theme === 'light' ? 'light' : 'dark',
        boardTheme: data.boardTheme || 'emerald',
        soundEnabled: data.soundEnabled ?? true,
        showCoordinates: data.showCoordinates ?? true,
        showLegalMoves: data.showLegalMoves ?? true,
        playerName: data.playerName || 'Club Player',
        aiStrength: (data.aiStrength as 1 | 2 | 3) || 2,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, settingsPath);
      } catch (e) {
        callbacks.onError(e as Error);
      }
    }
  );

  return () => {
    unsubReps();
    unsubFolders();
    unsubStats();
    unsubSettings();
  };
}
