import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  FileText,
  Flame,
  Globe,
  Headphones,
  Infinity as InfinityIcon,
  Keyboard,
  Library,
  Map,
  RotateCcw,
  Settings,
  UserCheck,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  ExerciseItem,
  ListeningLab,
  NavTab,
  PathLesson,
  ReadingPassage,
  UserMemory,
  UserProgress,
  VocabWord,
} from './types';
import coreWordsData from './data/coreWords.json';
import {
  addXpAndStreak,
  archiveResolvedMistake,
  createDefaultMemory,
  createDefaultProgress,
  getDueWordKeys,
  hydrateFromDurableBackup,
  loadProgress,
  migrateProgress,
  recordAnswerStats,
  requestPersistentStorage,
  saveProgress,
  updateWordProgress,
  upsertMistake,
} from './utils/storage';
import {
  buildDueReviewSession,
  buildLessonSession,
  buildListening179Session,
  buildListeningSession,
  buildMistakeReviewSession,
  buildParaphraseSession,
  buildReading538Session,
  buildReadingSession,
  buildSentenceSession,
  buildVocabSession,
  buildWriting100Session,
} from './utils/exerciseBuilder';
import { OwlMascot } from './components/OwlMascot';
import { PathView } from './components/PathView';
import { VocabBankView } from './components/VocabBankView';
import { DictationView } from './components/DictationView';
import { ListeningView } from './components/ListeningView';
import { ReadingView } from './components/ReadingView';
import { OpenBanksView } from './components/OpenBanksView';
import { ReviewView } from './components/ReviewView';
import { ResourcesView } from './components/ResourcesView';
import { AdminView } from './components/AdminView';
import { ExerciseRunner } from './components/ExerciseRunner';
import { AuthModal } from './components/AuthModal';
import {
  checkCloudHealth,
  CloudUser,
  fetchCloudProgress,
  fetchCurrentUser,
  logoutCloud,
  mergeProgress,
  progressHasData,
  pushCloudProgress,
  sendCloudHeartbeat,
  SyncState,
} from './utils/cloudSync';

interface ActiveSession {
  lessonId?: string;
  title: string;
  subtitle?: string;
  items: ExerciseItem[];
  xpReward: number;
}

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: typeof Map; activeColor: string; mobileHidden?: boolean }[] = [
  { id: 'path', label: '闯关路径', shortLabel: '路径', icon: Map, activeColor: '#58CC02' },
  { id: 'vocab', label: '词库闪卡', shortLabel: '单词', icon: BookOpen, activeColor: '#1CB0F6' },
  { id: 'dictation', label: '听写工坊', shortLabel: '听写', icon: Keyboard, activeColor: '#FF4B4B' },
  { id: 'listening', label: '听力实验室', shortLabel: '听力', icon: Headphones, activeColor: '#1899D6' },
  { id: 'reading', label: '阅读挑战', shortLabel: '阅读', icon: FileText, activeColor: '#A560E8' },
  { id: 'banks', label: '公开题库', shortLabel: '题库', icon: Library, activeColor: '#0EA5E9', mobileHidden: true },
  { id: 'review', label: '错题与设置', shortLabel: '错题', icon: RotateCcw, activeColor: '#FF9600' },
  { id: 'resources', label: '免费资源', shortLabel: '资源', icon: Globe, activeColor: '#E5A900', mobileHidden: true },
];

export default function App() {
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [tab, setTabState] = useState<NavTab>(() => loadProgress().memory?.lastTab || 'path');
  const [words, setWords] = useState<VocabWord[]>(coreWordsData as VocabWord[]);
  const [vocabLoading, setVocabLoading] = useState(true);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [storagePersisted, setStoragePersisted] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [vocabError, setVocabError] = useState(false);

  // Cloud account & auto-sync state
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [syncState, setSyncState] = useState<SyncState>('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(0);
  const [syncError, setSyncError] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [cloudReady, setCloudReady] = useState(false);
  const progressRef = useRef<UserProgress>(progress);
  const skipNextPushRef = useRef(false);
  const pushTimerRef = useRef<number | null>(null);
  progressRef.current = progress;

  const setTab = useCallback((nextTab: NavTab) => {
    setTabState(nextTab);
    setProgress((prev) => ({
      ...prev,
      memory: {
        ...createDefaultMemory(),
        ...(prev.memory || {}),
        lastTab: nextTab,
      },
    }));
  }, []);

  // Only persist AFTER initial IndexedDB hydration completes so empty defaults never overwrite backup!
  useEffect(() => {
    if (!hydrated) return;
    saveProgress(progress);
  }, [progress, hydrated]);

  // Request durable persistent storage & restore from IndexedDB mirror if localStorage was ever cleared
  useEffect(() => {
    let cancelled = false;
    void requestPersistentStorage().then((ok) => {
      if (!cancelled) setStoragePersisted(ok);
    });
    void hydrateFromDurableBackup(progress)
      .then((restored) => {
        if (!cancelled && restored) {
          setProgress(restored);
          if (restored.memory?.lastTab) setTabState(restored.memory.lastTab);
        }
      })
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reconcile local & cloud progress via field-level conflict-free merge (zero lost progress across devices!)
  const lastPullAtRef = useRef(0);
  const reconcileWithCloud = useCallback(async () => {
    setSyncState('syncing');
    setSyncError('');
    try {
      const local = progressRef.current;
      const remote = await fetchCloudProgress();
      lastPullAtRef.current = Date.now();
      const cloudMigrated = remote.progress ? migrateProgress(remote.progress) : null;
      const cloudHas = progressHasData(cloudMigrated);
      const localHas = progressHasData(local);

      if (cloudMigrated && cloudHas) {
        const merged = localHas ? mergeProgress(local, cloudMigrated) : cloudMigrated;
        const localStr = JSON.stringify({ ...local, lastSavedAt: 0 });
        const cloudStr = JSON.stringify({ ...cloudMigrated, lastSavedAt: 0 });
        const mergedStr = JSON.stringify({ ...merged, lastSavedAt: 0 });

        if (mergedStr !== localStr) {
          skipNextPushRef.current = true;
          saveProgress(merged);
          setProgress(merged);
          if (!localHas && cloudMigrated.memory?.lastTab) {
            setTabState(cloudMigrated.memory.lastTab);
          }
        }
        if (mergedStr !== cloudStr) {
          const res = await pushCloudProgress(merged);
          setLastSyncedAt(res.updatedAt || Date.now());
        } else {
          setLastSyncedAt(remote.updatedAt || Date.now());
        }
        setSyncState('synced');
      } else if (localHas || !cloudHas) {
        const res = await pushCloudProgress(local);
        setLastSyncedAt(res.updatedAt || Date.now());
        setSyncState('synced');
      } else {
        setLastSyncedAt(remote.updatedAt || Date.now());
        setSyncState('synced');
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : '网络异常');
      setSyncState('error');
    }
  }, []);

  // Boot-time cloud availability check & auto-restore session
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      const ok = await checkCloudHealth();
      if (cancelled) return;
      if (!ok) {
        setSyncState('unavailable');
        setCloudReady(true);
        return;
      }
      try {
        const me = await fetchCurrentUser();
        if (cancelled) return;
        if (me?.user) {
          setCloudUser(me.user);
          await reconcileWithCloud();
        } else {
          setSyncState('signed_out');
        }
      } catch {
        if (!cancelled) setSyncState('signed_out');
      } finally {
        if (!cancelled) setCloudReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, reconcileWithCloud]);

  // Auto-push progress changes (debounced 1.2s) whenever logged in
  useEffect(() => {
    if (!hydrated || !cloudReady || !cloudUser) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }
    if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null;
      setSyncState('syncing');
      setSyncError('');
      void pushCloudProgress(progressRef.current)
        .then((res) => {
          setLastSyncedAt(res.updatedAt || Date.now());
          setSyncState('synced');
        })
        .catch((err) => {
          setSyncError(err instanceof Error ? err.message : '同步失败');
          setSyncState('error');
        });
    }, 1200);
    return () => {
      if (pushTimerRef.current) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
    };
  }, [progress, hydrated, cloudReady, cloudUser]);

  // Flush pending sync immediately when user backgrounds the app on iPhone/desktop
  useEffect(() => {
    if (!cloudUser) return;
    const flush = () => {
      if (document.visibilityState === 'hidden' && pushTimerRef.current) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
        void pushCloudProgress(progressRef.current).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
    };
  }, [cloudUser]);

  // Lightweight online presence heartbeat + auto-pull merge when returning to this tab
  useEffect(() => {
    if (!cloudUser) return;
    const ping = () => {
      if (document.visibilityState === 'visible') {
        void sendCloudHeartbeat().catch(() => {});
        if (Date.now() - lastPullAtRef.current > 15_000) {
          void reconcileWithCloud();
        }
      }
    };
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void sendCloudHeartbeat().catch(() => {});
      }
    }, 45_000);
    document.addEventListener('visibilitychange', ping);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', ping);
    };
  }, [cloudUser, reconcileWithCloud]);

  const handleAuthenticated = useCallback(
    async (user: CloudUser) => {
      setCloudUser(user);
      setCloudReady(true);
      await reconcileWithCloud();
    },
    [reconcileWithCloud],
  );

  const handleCloudLogout = useCallback(async () => {
    try {
      await logoutCloud();
    } catch {
      // ignore network error on logout
    }
    if (pushTimerRef.current) {
      window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
    }
    setCloudUser(null);
    setLastSyncedAt(0);
    setSyncError('');
    setSyncState('signed_out');
    if (tab === 'admin') setTab('path');
  }, [tab, setTab]);

  // Load unified 5,540-word IELTS bank via Vite content-hashed chunk (immune to SW/redirect/query bugs!)
  const loadFullVocab = useCallback(() => {
    setVocabLoading(true);
    setVocabError(false);
    import('./data/vocab.json')
      .then((mod) => {
        const data = (mod.default ?? mod) as unknown as VocabWord[];
        if (Array.isArray(data) && data.length > 0) {
          setWords(data);
        } else {
          setVocabError(true);
        }
      })
      .catch(() => {
        setVocabError(true);
      })
      .finally(() => {
        setVocabLoading(false);
      });
  }, []);

  useEffect(() => {
    loadFullVocab();
  }, [loadFullVocab]);

  const dueWordKeys = useMemo(() => {
    const known = new Set(words.map((w) => w.w.toLowerCase()));
    return getDueWordKeys(progress.wordProgress).filter((k) => known.has(k));
  }, [progress.wordProgress, words]);

  const handleStartLesson = useCallback(
    (lesson: PathLesson) => {
      const items = buildLessonSession(lesson, words, progress.wordProgress);
      setSession({
        lessonId: lesson.id,
        title: lesson.title,
        subtitle: lesson.subtitle,
        items,
        xpReward: lesson.xpReward,
      });
    },
    [words, progress.wordProgress],
  );

  const handleQuickDrill = useCallback(
    (kind: 'vocab' | 'sentence' | 'paraphrase' | 'listening179' | 'reading538' | 'writing100' | 'mistakes' | 'due') => {
      if (kind === 'due') {
        const dueItems = buildDueReviewSession(words, progress.wordProgress, 8);
        if (dueItems.length > 0) {
          setSession({
            title: '记忆曲线到期复习',
            subtitle: `按遗忘顺序优先巩固最急需复习的 ${dueItems.length} 题`,
            items: dueItems,
            xpReward: 25,
          });
        }
      } else if (kind === 'vocab') {
        setSession({
          title: '随机 8 词速练',
          subtitle: `从 ${words.length.toLocaleString()} 词全库抽取（含到期复习）`,
          items: buildVocabSession(words, '全部', 7, progress.wordProgress),
          xpReward: 25,
        });
      } else if (kind === 'sentence') {
        setSession({
          title: '学术句型拼装特训',
          subtitle: 'Band 6.5–7.5+ 核心句式',
          items: buildSentenceSession(),
          xpReward: 25,
        });
      } else if (kind === 'paraphrase') {
        setSession({
          title: '同义替换消消乐',
          subtitle: '雅思听力/阅读高频替换',
          items: buildParaphraseSession(2),
          xpReward: 20,
        });
      } else if (kind === 'listening179') {
        setSession({
          title: '听力 179 同义替换特训',
          subtitle: '题干原词 ↔ 录音同义替换',
          items: buildListening179Session(8),
          xpReward: 30,
        });
      } else if (kind === 'reading538') {
        setSession({
          title: '阅读 538 考点词特训',
          subtitle: '第 1 类高概率必考替换词',
          items: buildReading538Session(0, 8),
          xpReward: 30,
        });
      } else if (kind === 'writing100') {
        setSession({
          title: '写作 100 句拼装实战',
          subtitle: '地道高分翻译核心句型',
          items: buildWriting100Session(5),
          xpReward: 30,
        });
      } else if (kind === 'mistakes' && progress.mistakes.length > 0) {
        setSession({
          title: '错题消灭专场',
          subtitle: '重练错题直到彻底掌握',
          items: buildMistakeReviewSession(progress.mistakes),
          xpReward: 30,
        });
      }
    },
    [words, progress.mistakes, progress.wordProgress],
  );

  const handleStartThemeQuiz = useCallback(
    (theme: string) => {
      setSession({
        title: theme === '全部' ? '全库随机 8 词闯关' : `${theme} · 词汇闯关`,
        subtitle: '英汉互选 + 听音辨词 + 拼写 + 连线（优先到期词）',
        items: buildVocabSession(words, theme, 7, progress.wordProgress),
        xpReward: 25,
      });
    },
    [words, progress.wordProgress],
  );

  const handleStartListeningLab = useCallback((lab: ListeningLab) => {
    setSession({
      title: `${lab.part} · ${lab.titleCn}`,
      subtitle: '真人多角色音频 · 可切换慢速或查看原文',
      items: buildListeningSession(lab),
      xpReward: 30,
    });
  }, []);

  const handleStartReadingPassage = useCallback((passage: ReadingPassage) => {
    setSession({
      title: passage.titleCn,
      subtitle: '答完自动高亮原文精确证据句',
      items: buildReadingSession(passage),
      xpReward: 35,
    });
  }, []);

  const handleStartCustomQuiz = useCallback(
    (title: string, subtitle: string, items: ExerciseItem[], xpReward: number) => {
      setSession({ title, subtitle, items, xpReward });
    },
    [],
  );

  // Unlimited mode: mistakes still auto-record gently, NEVER deducts hearts!
  const handleAnswerResult = useCallback((item: ExerciseItem, isCorrect: boolean) => {
    setProgress((prev) => {
      let next: UserProgress = {
        ...prev,
        ...recordAnswerStats(prev, item.kind, isCorrect),
      };
      if (item.wordRef) {
        next = {
          ...next,
          wordProgress: updateWordProgress(next.wordProgress, item.wordRef.w.toLowerCase(), isCorrect),
        };
      }
      if (isCorrect) {
        const hit = next.mistakes.find((m) => m.id === item.id);
        if (hit) {
          next = {
            ...next,
            mistakes: next.mistakes.filter((m) => m.id !== item.id),
            resolvedMistakes: archiveResolvedMistake(next.resolvedMistakes || [], hit),
          };
        }
      } else {
        const prevResolved = next.resolvedMistakes || [];
        next = {
          ...next,
          mistakes: upsertMistake(
            next.mistakes,
            {
              id: item.id,
              kind: item.kind,
              prompt: item.prompt,
              answer: item.answer,
              explanation: item.explanation,
              addedAt: Date.now(),
              item,
            },
            prevResolved,
          ),
          // If a previously mastered mistake is missed again, move it back to active queue
          resolvedMistakes: prevResolved.filter((m) => m.id !== item.id),
        };
      }
      return next;
    });
  }, []);

  const handleSessionComplete = useCallback(
    (stats: { accuracy: number; xpEarned: number; correctCount: number; totalCount: number }) => {
      setProgress((prev) => {
        let next = addXpAndStreak(prev, stats.xpEarned, stats.accuracy >= 80 ? 10 : 5);
        if (session?.lessonId) {
          const existing = next.completedLessons[session.lessonId];
          const nextTimes = (existing?.times || 0) + 1;
          next = {
            ...next,
            completedLessons: {
              ...next.completedLessons,
              [session.lessonId]: {
                score: stats.xpEarned,
                bestAccuracy: Math.max(existing?.bestAccuracy || 0, stats.accuracy),
                times: nextTimes,
                level: Math.min(5, Math.max(existing?.level || 0, nextTimes)),
              },
            },
          };
        }
        return next;
      });
    },
    [session?.lessonId],
  );

  const handleToggleStar = useCallback((wordKey: string) => {
    setProgress((prev) => {
      const cur = prev.wordProgress[wordKey] || { mastery: 0, nextReview: 0, lastSeen: 0, wrongCount: 0 };
      return {
        ...prev,
        wordProgress: {
          ...prev.wordProgress,
          [wordKey]: { ...cur, starred: !cur.starred },
        },
      };
    });
  }, []);

  const handleRemoveMistake = useCallback((id: string) => {
    setProgress((prev) => ({
      ...prev,
      mistakes: prev.mistakes.filter((m) => m.id !== id),
      resolvedMistakes: (prev.resolvedMistakes || []).filter((m) => m.id !== id),
    }));
  }, []);

  const handlePracticeArchivedMistakes = useCallback(() => {
    const archived = progress.resolvedMistakes || [];
    if (!archived.length) return;
    setSession({
      title: '历史错题回炉巩固',
      subtitle: '温故曾错过的题目，彻底防止复发',
      items: buildMistakeReviewSession(archived),
      xpReward: 25,
    });
  }, [progress.resolvedMistakes]);

  const handleUpdateSettings = useCallback((patch: Partial<UserProgress['settings']>) => {
    setProgress((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const handleUpdateDailyGoal = useCallback((goal: number) => {
    setProgress((prev) => ({ ...prev, dailyGoalXp: goal }));
  }, []);

  const handleResetAll = useCallback(() => {
    setProgress(createDefaultProgress());
  }, []);

  const handleImportProgress = useCallback((data: UserProgress) => {
    setProgress(migrateProgress(data));
  }, []);

  const handleAddXp = useCallback((xpDelta: number) => {
    setProgress((prev) => addXpAndStreak(prev, xpDelta, 0));
  }, []);

  const handleRecordWordResult = useCallback(
    (wordKey: string, isCorrect: boolean, xpIfCorrect = 3, wordObj?: VocabWord) => {
      setProgress((prev) => {
        const nextWordProgress = updateWordProgress(prev.wordProgress, wordKey, isCorrect);
        let next: UserProgress = { ...prev, wordProgress: nextWordProgress };
        if (isCorrect && xpIfCorrect > 0) {
          next = addXpAndStreak(next, xpIfCorrect, 0);
        }
        // Mirror word-spelling results into the permanent Mistake Book!
        if (wordObj) {
          const exId = `dict-word-${wordObj.w.toLowerCase().trim()}`;
          if (isCorrect) {
            const hit = next.mistakes.find((m) => m.id === exId);
            if (hit) {
              next = {
                ...next,
                mistakes: next.mistakes.filter((m) => m.id !== exId),
                resolvedMistakes: archiveResolvedMistake(next.resolvedMistakes || [], hit),
              };
            }
          } else {
            const prevResolved = next.resolvedMistakes || [];
            const exItem: ExerciseItem = {
              id: exId,
              kind: 'vocab-spell',
              badge: `词库拼写 · ${wordObj.t}`,
              prompt: wordObj.m,
              promptSub: `${wordObj.p} · 共 ${wordObj.w.length} 个字母`,
              audioText: wordObj.w,
              audioAccent: next.settings.accent,
              answer: wordObj.w,
              acceptedAnswers: [wordObj.w.toLowerCase()],
              explanation: wordObj.ex
                ? `正确拼写：${wordObj.w}\n例句：${wordObj.ex}${wordObj.exCn ? `\n译文：${wordObj.exCn}` : ''}`
                : `正确拼写：${wordObj.w}（${wordObj.m}）`,
              sourceLabel: wordObj.t,
              wordRef: wordObj,
            };
            next = {
              ...next,
              mistakes: upsertMistake(
                next.mistakes,
                {
                  id: exId,
                  kind: 'vocab-spell',
                  prompt: wordObj.m,
                  answer: wordObj.w,
                  explanation: exItem.explanation,
                  addedAt: Date.now(),
                  item: exItem,
                },
                prevResolved,
              ),
              resolvedMistakes: prevResolved.filter((m) => m.id !== exId),
            };
          }
        }
        return next;
      });
    },
    [],
  );

  const handleUpdateMemory = useCallback((patch: Partial<UserMemory>) => {
    setProgress((prev) => ({
      ...prev,
      memory: {
        ...createDefaultMemory(),
        ...(prev.memory || {}),
        ...patch,
        spellingCursor: {
          ...(prev.memory?.spellingCursor || {}),
          ...(patch.spellingCursor || {}),
        },
      },
    }));
  }, []);

  return (
    <div className="min-h-dvh text-[#2B3440]">
      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] flex-col border-r-2 border-[#E5E9F0] bg-white px-4 py-6 md:flex">
        <button
          type="button"
          onClick={() => setTab('path')}
          className="mb-7 flex items-center gap-2.5 px-2 text-left"
        >
          <OwlMascot mood="happy" size={38} />
          <div>
            <div className="text-xl font-black tracking-tight text-[#58CC02]">IELTSLingo</div>
            <div className="text-[10px] font-extrabold tracking-widest text-[#94A3B8]">
              无限畅练 · 全真整合版
            </div>
          </div>
        </button>

        <nav className="flex-1 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const active = tab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3 text-sm font-extrabold transition ${
                  active
                    ? 'border-[#84D8FF] bg-[#DDF4FF] text-[#117EB5]'
                    : 'border-transparent text-[#4B5563] hover:bg-[#F3F5F7]'
                }`}
              >
                <Icon
                  className="h-5 w-5 shrink-0 stroke-[2.5]"
                  style={{ color: active ? '#117EB5' : item.activeColor }}
                />
                <span>{item.label}</span>
                {item.id === 'review' && progress.mistakes.length > 0 && (
                  <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF4B4B] px-1.5 text-[10px] font-black text-white">
                    {progress.mistakes.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 space-y-2">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className={`flex w-full items-center gap-2.5 rounded-2xl border-2 px-3 py-2.5 text-left text-xs font-extrabold transition ${
              cloudUser
                ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7]'
                : 'border-[#E5E9F0] bg-[#F8FAFC] text-[#334155] hover:border-[#84D8FF] hover:bg-[#F0F9FF]'
            }`}
          >
            {cloudUser ? (
              <UserCheck className="h-4 w-4 shrink-0 text-[#58CC02]" />
            ) : (
              <Cloud className="h-4 w-4 shrink-0 text-[#1CB0F6]" />
            )}
            <span className="min-w-0 flex-1 truncate">
              {cloudUser
                ? cloudUser.displayName
                : syncState === 'unavailable'
                  ? '本地离线模式'
                  : '登录同步云端'}
            </span>
            {cloudUser && (
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  syncState === 'syncing'
                    ? 'animate-pulse bg-[#F59E0B]'
                    : syncState === 'error'
                      ? 'bg-[#EF4444]'
                      : 'bg-[#22C55E]'
                }`}
              />
            )}
          </button>

          <div className="flex items-center justify-between rounded-2xl border-2 border-[#E5E9F0] bg-[#F8FAFC] px-3 py-2.5">
            <span className="text-xs font-extrabold text-[#475569]">
              {progress.settings.accent === 'en-GB' ? 'UK 英式发音' : 'US 美式发音'}
            </span>
            <button
              type="button"
              onClick={() => handleUpdateSettings({ soundEnabled: !progress.settings.soundEnabled })}
              aria-label="切换音效"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#475569] shadow-sm hover:text-[#1899D6]"
            >
              {progress.settings.soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4 text-[#AFAFAF]" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Top Stats Bar */}
      <header className="pt-safe sticky top-0 z-30 flex items-center justify-between border-b-2 border-[#E5E9F0] bg-white/95 px-4 py-2.5 backdrop-blur md:hidden">
        <button type="button" onClick={() => setTab('path')} className="flex items-center gap-2">
          <OwlMascot mood="happy" size={28} />
          <span className="text-base font-black text-[#58CC02]">IELTSLingo</span>
        </button>
        <div className="flex items-center gap-2.5 text-xs font-black">
          <span className="flex items-center gap-1 text-[#FF9600]">
            <Flame className="h-4 w-4 fill-[#FF9600]" /> {progress.streak}
          </span>
          <span className="flex items-center gap-1 text-[#46A302]">
            <Zap className="h-4 w-4 fill-[#FFC800] text-[#FF9600]" /> {progress.xp}
          </span>
          <span className="flex items-center gap-0.5 rounded-full bg-[#E7FAD6] px-2 py-0.5 text-[11px] text-[#2D6A00]">
            <InfinityIcon className="h-3.5 w-3.5 stroke-[2.8]" />
          </span>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            aria-label="云端账号"
            className={`relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
              cloudUser ? 'bg-[#E7FAD6] text-[#3B8800]' : 'bg-[#EBF7FF] text-[#117EB5]'
            }`}
          >
            {cloudUser ? <UserCheck className="h-4 w-4" /> : <Cloud className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setTab('review')}
            aria-label="错题与设置"
            className={`relative flex h-8 w-8 items-center justify-center rounded-xl transition ${
              tab === 'review' ? 'bg-[#FFF4E0] text-[#FF9600]' : 'bg-[#F3F4F6] text-[#64748B]'
            }`}
          >
            <Settings className="h-4 w-4" />
            {progress.mistakes.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF4B4B] px-1 text-[9px] font-black text-white">
                {progress.mistakes.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="md:pl-[236px]">
        {tab === 'path' && (
          <PathView
            progress={progress}
            dueCount={dueWordKeys.length}
            onStartLesson={handleStartLesson}
            onQuickDrill={handleQuickDrill}
            onOpenTab={setTab}
          />
        )}
        {tab === 'vocab' && (
          <VocabBankView
            words={words}
            loading={vocabLoading}
            loadError={vocabError}
            onRetryLoad={loadFullVocab}
            progress={progress}
            onStartThemeQuiz={handleStartThemeQuiz}
            onToggleStar={handleToggleStar}
            onRecordWordResult={handleRecordWordResult}
            onUpdateMemory={handleUpdateMemory}
          />
        )}
        {tab === 'dictation' && (
          <DictationView
            progress={progress}
            onAddXp={handleAddXp}
            onAnswerResult={handleAnswerResult}
          />
        )}
        {tab === 'listening' && (
          <ListeningView
            progress={progress}
            onStartLab={handleStartListeningLab}
            onStartCustomQuiz={handleStartCustomQuiz}
          />
        )}
        {tab === 'reading' && (
          <ReadingView
            progress={progress}
            onStartPassage={handleStartReadingPassage}
            onStartCustomQuiz={handleStartCustomQuiz}
          />
        )}
        {tab === 'banks' && (
          <OpenBanksView onStartQuiz={handleStartCustomQuiz} />
        )}
        {tab === 'review' && (
          <ReviewView
            progress={progress}
            storagePersisted={storagePersisted}
            cloudUser={cloudUser}
            syncState={syncState}
            lastSyncedAt={lastSyncedAt}
            onOpenAuth={() => setAuthModalOpen(true)}
            onManualSync={() => void reconcileWithCloud()}
            onOpenAdmin={cloudUser?.isAdmin ? () => setTab('admin') : undefined}
            onStartMistakes={() => handleQuickDrill('mistakes')}
            onPracticeArchived={handlePracticeArchivedMistakes}
            onRemoveMistake={handleRemoveMistake}
            onUpdateSettings={handleUpdateSettings}
            onUpdateDailyGoal={handleUpdateDailyGoal}
            onOpenBanks={() => setTab('banks')}
            onOpenResources={() => setTab('resources')}
            onImportProgress={handleImportProgress}
            onResetAll={handleResetAll}
          />
        )}
        {tab === 'resources' && <ResourcesView />}
        {tab === 'admin' && (
          <AdminView
            currentUser={cloudUser}
            onOpenAuth={() => setAuthModalOpen(true)}
            onBack={() => setTab('path')}
          />
        )}
      </div>

      {/* Mobile Bottom Tab Bar — 6 core tabs including 错题 with live badge */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t-2 border-[#E5E9F0] bg-white px-1 pt-1.5 md:hidden">
        {NAV_ITEMS.filter((i) => !i.mobileHidden).map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 transition ${
                active ? 'bg-[#EBF7FF]' : ''
              }`}
            >
              <Icon
                className="h-5 w-5 stroke-[2.4]"
                style={{ color: active ? '#117EB5' : '#8C8C8C' }}
              />
              <span
                className={`text-[10px] font-extrabold ${
                  active ? 'text-[#117EB5]' : 'text-[#777777]'
                }`}
              >
                {item.shortLabel}
              </span>
              {item.id === 'review' && progress.mistakes.length > 0 && (
                <span className="absolute right-1.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF4B4B] px-1 text-[9px] font-black text-white">
                  {progress.mistakes.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Fullscreen Interactive Exercise Runner (Unlimited mode!) */}
      {session && (
        <ExerciseRunner
          title={session.title}
          subtitle={session.subtitle}
          items={session.items}
          xpReward={session.xpReward}
          progress={progress}
          onExit={() => setSession(null)}
          onAnswerResult={handleAnswerResult}
          onComplete={handleSessionComplete}
        />
      )}
      {/* Cloud Account Login / Sync Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        user={cloudUser}
        syncState={syncState}
        lastSyncedAt={lastSyncedAt}
        syncError={syncError}
        onAuthenticated={handleAuthenticated}
        onLogout={handleCloudLogout}
        onManualSync={reconcileWithCloud}
        onOpenAdmin={() => setTab('admin')}
      />
    </div>
  );
}
