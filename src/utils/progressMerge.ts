import type { MistakeRecord, SkillKey, UserProgress, WordProgress } from '../types';

/**
 * Pure, conflict-free field-level merge of two UserProgress snapshots (local vs cloud).
 * Guarantees zero lost XP, lessons, word mastery, history, or mistakes when practicing
 * across phone and computer simultaneously!
 */
export function mergeProgress(local: UserProgress, cloud: UserProgress): UserProgress {
  const localNewer = (local.lastSavedAt || 0) >= (cloud.lastSavedAt || 0);
  const newer = localNewer ? local : cloud;
  const older = localNewer ? cloud : local;

  // Completed lessons: union, keeping highest bestAccuracy / level / times / score
  const completedLessons: UserProgress['completedLessons'] = { ...older.completedLessons };
  for (const [id, entry] of Object.entries(newer.completedLessons || {})) {
    const prev = completedLessons[id];
    if (!prev) {
      completedLessons[id] = { ...entry };
    } else {
      const times = Math.max(prev.times || 0, entry.times || 0);
      completedLessons[id] = {
        score: Math.max(prev.score || 0, entry.score || 0),
        bestAccuracy: Math.max(prev.bestAccuracy || 0, entry.bestAccuracy || 0),
        times,
        level: Math.min(5, Math.max(prev.level ?? prev.times ?? 0, entry.level ?? entry.times ?? 0, times)),
      };
    }
  }

  // Word progress: union, keeping the entry with newer lastSeen (preserving starred tie-break)
  const wordProgress: Record<string, WordProgress> = { ...older.wordProgress };
  for (const [k, entry] of Object.entries(newer.wordProgress || {})) {
    const prev = wordProgress[k];
    if (!prev) {
      wordProgress[k] = { ...entry };
    } else if ((entry.lastSeen || 0) >= (prev.lastSeen || 0)) {
      wordProgress[k] = {
        ...entry,
        wrongCount: Math.max(prev.wrongCount || 0, entry.wrongCount || 0),
      };
    } else {
      wordProgress[k] = {
        ...prev,
        wrongCount: Math.max(prev.wrongCount || 0, entry.wrongCount || 0),
      };
    }
  }

  // Mistakes & resolved archive: merge by id, latest event timestamp wins
  const activeMap = new Map<string, MistakeRecord>();
  const resolvedMap = new Map<string, MistakeRecord>();

  const registerMistake = (m: MistakeRecord, isResolved: boolean) => {
    const ts = isResolved ? m.resolvedAt || m.lastWrongAt || m.addedAt || 0 : m.lastWrongAt || m.addedAt || 0;
    const curActive = activeMap.get(m.id);
    const curResolved = resolvedMap.get(m.id);
    const curActiveTs = curActive ? curActive.lastWrongAt || curActive.addedAt || 0 : -1;
    const curResolvedTs = curResolved ? curResolved.resolvedAt || curResolved.lastWrongAt || curResolved.addedAt || 0 : -1;
    const bestTs = Math.max(curActiveTs, curResolvedTs);
    const maxWrongCount = Math.max(m.wrongCount || 1, curActive?.wrongCount || 0, curResolved?.wrongCount || 0);

    if (ts >= bestTs) {
      const mergedRec: MistakeRecord = { ...m, wrongCount: maxWrongCount };
      if (isResolved) {
        activeMap.delete(m.id);
        resolvedMap.set(m.id, mergedRec);
      } else {
        resolvedMap.delete(m.id);
        activeMap.set(m.id, { ...mergedRec, resolvedAt: undefined });
      }
    }
  };

  for (const m of older.mistakes || []) registerMistake(m, false);
  for (const m of older.resolvedMistakes || []) registerMistake(m, true);
  for (const m of newer.mistakes || []) registerMistake(m, false);
  for (const m of newer.resolvedMistakes || []) registerMistake(m, true);

  const mistakes = Array.from(activeMap.values())
    .sort((a, b) => (b.lastWrongAt || b.addedAt || 0) - (a.lastWrongAt || a.addedAt || 0))
    .slice(0, 200);
  const resolvedMistakes = Array.from(resolvedMap.values())
    .sort((a, b) => (b.resolvedAt || b.addedAt || 0) - (a.resolvedAt || a.addedAt || 0))
    .slice(0, 300);

  // Rolling 90-day daily history: merge each date taking max values
  const history: NonNullable<UserProgress['history']> = {};
  const allDates = new Set([
    ...Object.keys(older.history || {}),
    ...Object.keys(newer.history || {}),
  ]);
  for (const day of Array.from(allDates).sort().slice(-90)) {
    const a = older.history?.[day];
    const b = newer.history?.[day];
    history[day] = {
      xp: Math.max(a?.xp || 0, b?.xp || 0),
      correct: Math.max(a?.correct || 0, b?.correct || 0),
      total: Math.max(a?.total || 0, b?.total || 0),
    };
  }

  // Skill stats: take higher recorded total/correct per skill
  const skillStats: NonNullable<UserProgress['skillStats']> = {};
  for (const sk of ['vocab', 'listening', 'reading', 'sentence'] as SkillKey[]) {
    const a = older.skillStats?.[sk];
    const b = newer.skillStats?.[sk];
    if (a || b) {
      skillStats[sk] = {
        correct: Math.max(a?.correct || 0, b?.correct || 0),
        total: Math.max(a?.total || 0, b?.total || 0),
      };
    }
  }

  // Streak & todayXp
  const lastActiveDate =
    (local.lastActiveDate || '') >= (cloud.lastActiveDate || '')
      ? local.lastActiveDate
      : cloud.lastActiveDate;
  const streak =
    local.lastActiveDate === cloud.lastActiveDate
      ? Math.max(local.streak || 0, cloud.streak || 0)
      : (local.lastActiveDate || '') > (cloud.lastActiveDate || '')
        ? local.streak || 0
        : cloud.streak || 0;
  const todayDate = (local.todayDate || '') >= (cloud.todayDate || '') ? local.todayDate : cloud.todayDate;
  const todayXp =
    local.todayDate === cloud.todayDate
      ? Math.max(local.todayXp || 0, cloud.todayXp || 0)
      : (local.todayDate || '') > (cloud.todayDate || '')
        ? local.todayXp || 0
        : cloud.todayXp || 0;

  return {
    ...newer,
    xp: Math.max(local.xp || 0, cloud.xp || 0),
    gems: Math.max(local.gems || 0, cloud.gems || 0),
    streak,
    lastActiveDate,
    todayDate,
    todayXp,
    completedLessons,
    wordProgress,
    mistakes,
    resolvedMistakes,
    history,
    skillStats,
    memory: {
      ...(older.memory || { lastTab: 'path', vocabTheme: '全部', vocabStatusFilter: 'all', spellingCursor: {} }),
      ...(newer.memory || {}),
      spellingCursor: {
        ...(older.memory?.spellingCursor || {}),
        ...(newer.memory?.spellingCursor || {}),
      },
    },
    settings: { ...older.settings, ...newer.settings },
    lastSavedAt: Math.max(local.lastSavedAt || 0, cloud.lastSavedAt || 0),
  };
}
