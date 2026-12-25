import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// Compile TypeScript pure utility modules to a temp dir using tsc so zero extra test deps are needed
const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'ieltslingo-test-'));
const tsconfigPath = path.join(tmpOut, 'tsconfig.json');
fs.writeFileSync(
  tsconfigPath,
  JSON.stringify({
    compilerOptions: {
      target: 'ES2020',
      module: 'CommonJS',
      moduleResolution: 'Node',
      esModuleInterop: true,
      strict: false,
      skipLibCheck: true,
      outDir: tmpOut,
    },
    files: [
      path.resolve('src/types.ts'),
      path.resolve('src/utils/storage.ts'),
      path.resolve('src/utils/progressMerge.ts'),
    ],
  }),
);

execFileSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['tsc', '-p', tsconfigPath],
  { stdio: 'inherit', shell: process.platform === 'win32' },
);

const {
  createDefaultProgress,
  migrateProgress,
  updateWordProgress,
  getDueWordKeys,
  recordAnswerStats,
  SRS_INTERVALS_MS,
} = await import(`file://${path.join(tmpOut, 'utils/storage.js').replace(/\\/g, '/')}`);
const { mergeProgress } = await import(
  `file://${path.join(tmpOut, 'utils/progressMerge.js').replace(/\\/g, '/')}`
);

test('updateWordProgress climbs 0->5 with increasing SRS intervals and drops on mistake', () => {
  const t0 = 1_000_000;
  let map = {};
  map = updateWordProgress(map, 'abandon', true, t0);
  assert.equal(map.abandon.mastery, 1);
  assert.equal(map.abandon.nextReview, t0 + SRS_INTERVALS_MS[1]);

  for (let i = 0; i < 6; i++) {
    map = updateWordProgress(map, 'abandon', true, t0);
  }
  assert.equal(map.abandon.mastery, 5);
  assert.equal(map.abandon.nextReview, t0 + SRS_INTERVALS_MS[5]);

  map = updateWordProgress(map, 'abandon', false, t0);
  assert.equal(map.abandon.mastery, 4);
  assert.equal(map.abandon.wrongCount, 1);
});

test('getDueWordKeys returns only overdue words sorted oldest-first', () => {
  const now = 10_000_000;
  const map = {
    later: { mastery: 2, nextReview: now + 5000, lastSeen: now, wrongCount: 0 },
    dueOld: { mastery: 0, nextReview: now - 9000, lastSeen: now - 20000, wrongCount: 1 },
    dueNew: { mastery: 1, nextReview: now - 1000, lastSeen: now - 5000, wrongCount: 0 },
    unseen: { mastery: 0, nextReview: 0, lastSeen: 0, wrongCount: 0 },
  };
  assert.deepEqual(getDueWordKeys(map, now), ['dueOld', 'dueNew']);
});

test('migrateProgress preserves legacy v2 data and initializes history/skillStats', () => {
  const migrated = migrateProgress({
    xp: 420,
    completedLessons: { 'u1-v1': { score: 30, bestAccuracy: 100, times: 2 } },
    wordProgress: { test: { mastery: 2, nextReview: 123, lastSeen: 100, wrongCount: 1 } },
    mistakes: [],
  });
  assert.equal(migrated.xp, 420);
  assert.equal(migrated.completedLessons['u1-v1'].times, 2);
  assert.equal(migrated.wordProgress.test.mastery, 2);
  assert.deepEqual(migrated.history, {});
  assert.deepEqual(migrated.skillStats, {});
});

test('recordAnswerStats updates daily history and skill accuracy counters', () => {
  const base = createDefaultProgress();
  const s1 = recordAnswerStats(base, 'listening-mcq', true);
  assert.equal(s1.skillStats.listening.correct, 1);
  assert.equal(s1.skillStats.listening.total, 1);
  const p1 = { ...base, ...s1 };
  const s2 = recordAnswerStats(p1, 'listening-gap', false);
  assert.equal(s2.skillStats.listening.correct, 1);
  assert.equal(s2.skillStats.listening.total, 2);
});

test('mergeProgress merges concurrent phone & desktop sessions without losing data', () => {
  const now = Date.now();
  const local = {
    ...createDefaultProgress(),
    xp: 120,
    lastSavedAt: now - 1000,
    completedLessons: {
      'u1-v1': { score: 25, bestAccuracy: 80, times: 1, level: 1 },
      'u1-v2': { score: 30, bestAccuracy: 100, times: 1, level: 1 },
    },
    wordProgress: {
      apple: { mastery: 2, nextReview: now + 10000, lastSeen: now - 500, wrongCount: 1 },
    },
    mistakes: [
      { id: 'm1', kind: 'vocab-mcq', prompt: 'p1', answer: 'a1', explanation: 'e1', addedAt: now - 5000, lastWrongAt: now - 500, wrongCount: 1, item: {} },
    ],
    resolvedMistakes: [],
    history: { '2026-12-25': { xp: 50, correct: 4, total: 5 } },
    skillStats: { vocab: { correct: 4, total: 5 } },
  };
  const cloud = {
    ...createDefaultProgress(),
    xp: 180,
    lastSavedAt: now,
    completedLessons: {
      'u1-v1': { score: 35, bestAccuracy: 95, times: 3, level: 3 },
      'u2-v1': { score: 20, bestAccuracy: 70, times: 1, level: 1 },
    },
    wordProgress: {
      apple: { mastery: 1, nextReview: now + 5000, lastSeen: now - 2000, wrongCount: 2 },
      banana: { mastery: 3, nextReview: now + 20000, lastSeen: now, wrongCount: 0 },
    },
    mistakes: [
      { id: 'm2', kind: 'reading-tfng', prompt: 'p2', answer: 'TRUE', explanation: 'e2', addedAt: now - 2000, lastWrongAt: now - 1000, wrongCount: 1, item: {} },
    ],
    resolvedMistakes: [
      { id: 'm1', kind: 'vocab-mcq', prompt: 'p1', answer: 'a1', explanation: 'e1', addedAt: now - 5000, lastWrongAt: now - 500, resolvedAt: now - 100, wrongCount: 1, item: {} },
    ],
    history: { '2026-12-25': { xp: 80, correct: 7, total: 8 }, '2026-12-24': { xp: 30, correct: 3, total: 4 } },
    skillStats: { listening: { correct: 3, total: 4 } },
  };

  const merged = mergeProgress(local, cloud);
  assert.equal(merged.xp, 180);
  assert.deepEqual(Object.keys(merged.completedLessons).sort(), ['u1-v1', 'u1-v2', 'u2-v1']);
  assert.equal(merged.completedLessons['u1-v1'].bestAccuracy, 95);
  assert.equal(merged.completedLessons['u1-v1'].level, 3);
  assert.equal(merged.wordProgress.apple.mastery, 2); // newer lastSeen wins
  assert.equal(merged.wordProgress.apple.wrongCount, 2); // max wrongCount kept
  assert.equal(merged.wordProgress.banana.mastery, 3);
  // m1 resolved more recently than lastWrongAt -> stays in resolvedMistakes, not active
  assert.deepEqual(merged.mistakes.map((m) => m.id), ['m2']);
  assert.deepEqual(merged.resolvedMistakes.map((m) => m.id), ['m1']);
  assert.equal(merged.history['2026-12-25'].xp, 80);
  assert.equal(merged.history['2026-12-24'].xp, 30);
  assert.equal(merged.skillStats.vocab.total, 5);
  assert.equal(merged.skillStats.listening.total, 4);
});

test.after(() => {
  fs.rmSync(tmpOut, { recursive: true, force: true });
});
