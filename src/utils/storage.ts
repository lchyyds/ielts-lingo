import { MistakeRecord, UserMemory, UserProgress, WordProgress } from '../types';

const STORAGE_KEY = 'ieltslingo_progress_v1';
const BACKUP_LS_KEY = 'ieltslingo_progress_backup_v1';
const IDB_NAME = 'ieltslingo_durable_db';
const IDB_STORE = 'snapshots';
const HEART_REGEN_MS = 10 * 60 * 1000;

export const APP_VERSION = '2.8.1';
export const SCHEMA_VERSION = 3;

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayKey(): string {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultMemory(): UserMemory {
  return {
    lastTab: 'path',
    vocabTheme: '全部',
    vocabStatusFilter: 'all',
    spellingCursor: {},
  };
}

export function createDefaultProgress(): UserProgress {
  const today = getTodayKey();
  return {
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    lastSavedAt: 0,
    xp: 0,
    gems: 50,
    hearts: 5,
    maxHearts: 5,
    heartsUpdatedAt: Date.now(),
    streak: 0,
    lastActiveDate: '',
    todayXp: 0,
    todayDate: today,
    dailyGoalXp: 50,
    completedLessons: {},
    wordProgress: {},
    mistakes: [],
    resolvedMistakes: [],
    memory: createDefaultMemory(),
    settings: {
      soundEnabled: true,
      accent: 'en-US',
      speechRate: 0.95,
      autoPlayAudio: true,
    },
  };
}

/**
 * Safely merges older versions of saved progress into the latest schema
 * without EVER dropping XP, streaks, completed lessons, word mastery, or mistakes.
 */
export function migrateProgress(raw: Partial<UserProgress> | null | undefined): UserProgress {
  const base = createDefaultProgress();
  if (!raw || typeof raw !== 'object') return base;

  const merged: UserProgress = {
    ...base,
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    completedLessons: { ...(raw.completedLessons || {}) },
    wordProgress: { ...(raw.wordProgress || {}) },
    mistakes: Array.isArray(raw.mistakes) ? raw.mistakes : [],
    resolvedMistakes: Array.isArray(raw.resolvedMistakes) ? raw.resolvedMistakes : [],
    memory: {
      ...createDefaultMemory(),
      ...(raw.memory || {}),
      spellingCursor: { ...(raw.memory?.spellingCursor || {}) },
    },
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      // Migrate once to user's preferred default US accent when upgrading from schema < 3
      accent: (raw.schemaVersion || 0) < 3 ? 'en-US' : raw.settings?.accent || 'en-US',
    },
  };

  const today = getTodayKey();
  if (merged.todayDate !== today) {
    merged.todayDate = today;
    merged.todayXp = 0;
  }
  if (merged.lastActiveDate && merged.lastActiveDate !== today && merged.lastActiveDate !== getYesterdayKey()) {
    merged.streak = 0;
  }
  return refillHeartsIfElapsed(merged);
}

export function hasMeaningfulData(p: UserProgress): boolean {
  return (
    p.xp > 0 ||
    Object.keys(p.completedLessons).length > 0 ||
    Object.keys(p.wordProgress).length > 0 ||
    p.mistakes.length > 0 ||
    Object.keys(p.memory?.spellingCursor || {}).length > 0
  );
}

// --- IndexedDB Durable Mirror (protects against Safari/browser cache eviction & updates) ---
function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIdbKey(key: string, value: UserProgress): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function readIdbKey(key: string): Promise<UserProgress | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as UserProgress) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return false;
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(BACKUP_LS_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    const prevVersion = parsed.appVersion || '1.0.0';
    const migrated = migrateProgress(parsed);
    if (prevVersion !== APP_VERSION && hasMeaningfulData(migrated)) {
      // Save automatic pre-upgrade snapshot in IndexedDB for safety across updates
      void writeIdbKey(`pre_upgrade_${prevVersion}`, migrated);
    }
    return migrated;
  } catch {
    return createDefaultProgress();
  }
}

/**
 * Called asynchronously on boot: if localStorage was wiped by OS/browser update,
 * transparently restores the latest mirrored progress from IndexedDB.
 */
export async function hydrateFromDurableBackup(current: UserProgress): Promise<UserProgress | null> {
  const backed = await readIdbKey('latest');
  if (!backed) return null;
  const migrated = migrateProgress(backed);
  const currentHasData = hasMeaningfulData(current);
  const backupHasData = hasMeaningfulData(migrated);
  if (!backupHasData) return null;

  if (!currentHasData) {
    saveProgress(migrated);
    return migrated;
  }

  // If IndexedDB has strictly richer progress (e.g. after partial storage reset), restore it
  const backedScore =
    migrated.xp +
    Object.keys(migrated.wordProgress).length * 5 +
    migrated.mistakes.length * 3 +
    (migrated.resolvedMistakes?.length || 0) * 3;
  const curScore =
    current.xp +
    Object.keys(current.wordProgress).length * 5 +
    current.mistakes.length * 3 +
    (current.resolvedMistakes?.length || 0) * 3;
  if (backedScore > curScore) {
    saveProgress(migrated);
    return migrated;
  }
  return null;
}

export function refillHeartsIfElapsed(progress: UserProgress): UserProgress {
  if (progress.hearts >= progress.maxHearts) {
    return { ...progress, heartsUpdatedAt: Date.now() };
  }
  const elapsed = Date.now() - (progress.heartsUpdatedAt || Date.now());
  const gained = Math.floor(elapsed / HEART_REGEN_MS);
  if (gained <= 0) return progress;
  const nextHearts = Math.min(progress.maxHearts, progress.hearts + gained);
  return {
    ...progress,
    hearts: nextHearts,
    heartsUpdatedAt: nextHearts >= progress.maxHearts ? Date.now() : progress.heartsUpdatedAt + gained * HEART_REGEN_MS,
  };
}

let idbTimer: number | null = null;

export function saveProgress(progress: UserProgress): void {
  const stamped: UserProgress = {
    ...progress,
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    lastSavedAt: Date.now(),
  };
  try {
    const serialized = JSON.stringify(stamped);
    localStorage.setItem(STORAGE_KEY, serialized);
    localStorage.setItem(BACKUP_LS_KEY, serialized);
  } catch {
    // ignore quota errors
  }
  if (typeof window !== 'undefined') {
    if (idbTimer) window.clearTimeout(idbTimer);
    idbTimer = window.setTimeout(() => {
      void writeIdbKey('latest', stamped);
    }, 300);
  }
}

export function addXpAndStreak(progress: UserProgress, xpDelta: number, gemsDelta = 0): UserProgress {
  const today = getTodayKey();
  const yesterday = getYesterdayKey();
  let streak = progress.streak;
  if (progress.lastActiveDate !== today) {
    streak = progress.lastActiveDate === yesterday ? progress.streak + 1 : 1;
  }
  const todayXp = progress.todayDate === today ? progress.todayXp + xpDelta : xpDelta;
  return {
    ...progress,
    xp: progress.xp + xpDelta,
    gems: progress.gems + gemsDelta,
    todayXp,
    todayDate: today,
    streak,
    lastActiveDate: today,
  };
}

export function updateWordProgress(
  map: Record<string, WordProgress>,
  wordKey: string,
  correct: boolean,
): Record<string, WordProgress> {
  const now = Date.now();
  const prev = map[wordKey] || { mastery: 0, nextReview: 0, lastSeen: 0, wrongCount: 0 };
  const mastery = correct ? Math.min(3, prev.mastery + 1) : Math.max(0, prev.mastery - 1);
  const intervals = [10 * 60 * 1000, 6 * 3600 * 1000, 24 * 3600 * 1000, 72 * 3600 * 1000];
  return {
    ...map,
    [wordKey]: {
      ...prev,
      mastery,
      lastSeen: now,
      nextReview: now + intervals[mastery],
      wrongCount: correct ? prev.wrongCount : prev.wrongCount + 1,
    },
  };
}

export function upsertMistake(
  mistakes: MistakeRecord[],
  record: MistakeRecord,
  previousArchive: MistakeRecord[] = [],
): MistakeRecord[] {
  const existing =
    mistakes.find((m) => m.id === record.id) ||
    previousArchive.find((m) => m.id === record.id);
  const now = Date.now();
  const merged: MistakeRecord = {
    ...record,
    addedAt: existing?.addedAt ?? record.addedAt,
    wrongCount: (existing?.wrongCount ?? 1) + (existing ? 1 : 0),
    lastWrongAt: now,
    resolvedAt: undefined,
  };
  const filtered = mistakes.filter((m) => m.id !== record.id);
  return [merged, ...filtered].slice(0, 200);
}

export function archiveResolvedMistake(
  resolved: MistakeRecord[],
  mistake: MistakeRecord,
): MistakeRecord[] {
  const now = Date.now();
  const entry: MistakeRecord = {
    ...mistake,
    wrongCount: mistake.wrongCount ?? 1,
    resolvedAt: now,
  };
  const filtered = resolved.filter((m) => m.id !== mistake.id);
  return [entry, ...filtered].slice(0, 300);
}
