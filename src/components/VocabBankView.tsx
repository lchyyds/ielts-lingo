import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Keyboard,
  LayoutGrid,
  Lightbulb,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Star,
  Turtle,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { UserProgress, VocabStatusFilter, VocabWord } from '../types';
import { playSfx, playWordAudio, speakText, stopSpeech } from '../utils/audio';
import { computeSpellingDiff, normalizeText } from '../utils/exerciseBuilder';
import { MorphemeCard } from './MorphemeCard';

interface VocabBankViewProps {
  words: VocabWord[];
  loading: boolean;
  loadError?: boolean;
  onRetryLoad?: () => void;
  progress: UserProgress;
  onStartThemeQuiz: (theme: string) => void;
  onToggleStar: (wordKey: string) => void;
  onRecordWordResult: (wordKey: string, isCorrect: boolean, xpIfCorrect?: number, wordObj?: VocabWord) => void;
  onUpdateMemory: (patch: {
    vocabTheme?: string;
    vocabStatusFilter?: VocabStatusFilter;
    spellingCursor?: Record<string, number>;
  }) => void;
}

const PRIORITY_THEMES = [
  '全部',
  '学校教育',
  '自然地理',
  '植物研究',
  '动物保护',
  '太空探索',
  '科技发明',
  '文化历史',
  '语言演化',
  '身心健康',
  '饮食健康',
  '社会经济',
  '国家政府',
  '交通旅行',
  '沙场争锋',
  '行为动作',
  '娱乐运动',
  '物品材料',
  '时尚潮流',
  '时间日期',
  '社区生活',
  '核心高频',
];

function maskWordInSentence(sentence: string, word: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`\\b${escaped}[a-z]*\\b`, 'gi');
  return sentence.replace(rx, '____');
}

export function VocabBankView({
  words,
  loading,
  loadError,
  onRetryLoad,
  progress,
  onStartThemeQuiz,
  onToggleStar,
  onRecordWordResult,
  onUpdateMemory,
}: VocabBankViewProps) {
  const theme = progress.memory?.vocabTheme || '全部';
  const statusFilter: VocabStatusFilter = progress.memory?.vocabStatusFilter || 'all';
  const spellingCursors = progress.memory?.spellingCursor || {};

  const [viewMode, setViewMode] = useState<'cards' | 'spelling'>('cards');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(40);
  const [flashWord, setFlashWord] = useState<VocabWord | null>(null);
  const [flipped, setFlipped] = useState(false);

  // Spelling mode local state
  const [typed, setTyped] = useState('');
  const [spellStatus, setSpellStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [showHint, setShowHint] = useState(false);
  const [onlyWrongRound, setOnlyWrongRound] = useState(false);
  const [sessionWrongWords, setSessionWrongWords] = useState<VocabWord[]>([]);
  const [wrongIdx, setWrongIdx] = useState(0);
  const [sessionRightCount, setSessionRightCount] = useState(0);
  const [sessionTotalCount, setSessionTotalCount] = useState(0);
  const [spellAccent, setSpellAccent] = useState<'en-GB' | 'en-US'>(progress.settings.accent);

  const spellInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => stopSpeech(), []);

  const themeCounts = useMemo(() => {
    const map: Record<string, number> = { 全部: words.length };
    words.forEach((w) => {
      map[w.t] = (map[w.t] || 0) + 1;
      w.zj?.forEach((z) => {
        if (z !== w.t) map[z] = (map[z] || 0) + 1;
      });
    });
    return map;
  }, [words]);

  const allThemes = useMemo(() => {
    const extra = Object.keys(themeCounts).filter((k) => !PRIORITY_THEMES.includes(k));
    return [
      ...PRIORITY_THEMES.filter((t) => themeCounts[t] > 0),
      ...extra.sort((a, b) => (themeCounts[b] || 0) - (themeCounts[a] || 0)),
    ];
  }, [themeCounts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = Date.now();
    return words.filter((w) => {
      if (theme !== '全部' && w.t !== theme && !(w.zj && w.zj.includes(theme))) return false;
      const wp = progress.wordProgress[w.w.toLowerCase()];
      if (statusFilter === 'starred' && !wp?.starred) return false;
      if (statusFilter === 'unmastered' && (wp?.mastery || 0) >= 2) return false;
      if (statusFilter === 'review') {
        const needsReview = wp && (wp.wrongCount > 0 || (wp.nextReview > 0 && wp.nextReview <= now));
        if (!needsReview) return false;
      }
      if (!q) return true;
      return (
        w.w.toLowerCase().includes(q) ||
        w.m.toLowerCase().includes(q) ||
        (w.ext && w.ext.toLowerCase().includes(q)) ||
        false
      );
    });
  }, [words, theme, query, statusFilter, progress.wordProgress]);

  const masteredCount = useMemo(
    () => Object.values(progress.wordProgress).filter((p) => p.mastery >= 2).length,
    [progress.wordProgress],
  );

  // Active spelling queue & cursor (persisted per theme+status!)
  const cursorKey = `${theme}::${statusFilter}`;
  const activeSpellPool = onlyWrongRound ? sessionWrongWords : filtered;
  const savedCursor = spellingCursors[cursorKey] || 0;
  const safeIdx = onlyWrongRound
    ? Math.min(wrongIdx, Math.max(0, activeSpellPool.length - 1))
    : Math.min(savedCursor, Math.max(0, activeSpellPool.length - 1));
  const curSpellWord = activeSpellPool[safeIdx];

  const setCursorForTheme = (nextIndex: number) => {
    onUpdateMemory({
      spellingCursor: {
        ...spellingCursors,
        [cursorKey]: nextIndex,
      },
    });
  };

  // Auto-play pronunciation & focus input when current spelling word changes
  useEffect(() => {
    if (viewMode !== 'spelling' || !curSpellWord) return;
    setTyped('');
    setSpellStatus('idle');
    setShowHint(false);
    if (progress.settings.autoPlayAudio) {
      const t = window.setTimeout(() => {
        playWordAudio(curSpellWord.w, { accent: spellAccent, rate: progress.settings.speechRate });
      }, 150);
      const f = window.setTimeout(() => spellInputRef.current?.focus(), 120);
      return () => {
        window.clearTimeout(t);
        window.clearTimeout(f);
      };
    }
    const f = window.setTimeout(() => spellInputRef.current?.focus(), 120);
    return () => window.clearTimeout(f);
  }, [viewMode, curSpellWord?.id, onlyWrongRound]);

  const handleSelectTheme = (nextTheme: string) => {
    setVisibleCount(40);
    setOnlyWrongRound(false);
    setSessionWrongWords([]);
    onUpdateMemory({ vocabTheme: nextTheme });
  };

  const handleSelectStatus = (nextStatus: VocabStatusFilter) => {
    setVisibleCount(40);
    setOnlyWrongRound(false);
    onUpdateMemory({ vocabStatusFilter: nextStatus });
  };

  const handleCheckSpelling = () => {
    if (!curSpellWord || spellStatus !== 'idle' || !typed.trim()) return;
    const ok = normalizeText(typed) === normalizeText(curSpellWord.w);
    setSessionTotalCount((c) => c + 1);
    onRecordWordResult(curSpellWord.w.toLowerCase(), ok, 3, curSpellWord);
    if (ok) {
      setSpellStatus('correct');
      setSessionRightCount((c) => c + 1);
      playSfx('correct', progress.settings.soundEnabled);
      if (onlyWrongRound) {
        setSessionWrongWords((prev) => prev.filter((w) => w.id !== curSpellWord.id));
      }
    } else {
      setSpellStatus('wrong');
      playSfx('wrong', progress.settings.soundEnabled);
      if (!onlyWrongRound) {
        setSessionWrongWords((prev) =>
          prev.some((p) => p.id === curSpellWord.id) ? prev : [...prev, curSpellWord],
        );
      }
    }
  };

  const handleRevealSpelling = () => {
    if (!curSpellWord || spellStatus !== 'idle') return;
    setSpellStatus('wrong');
    setSessionTotalCount((c) => c + 1);
    onRecordWordResult(curSpellWord.w.toLowerCase(), false, 0, curSpellWord);
    playSfx('wrong', progress.settings.soundEnabled);
    if (!onlyWrongRound) {
      setSessionWrongWords((prev) =>
        prev.some((p) => p.id === curSpellWord.id) ? prev : [...prev, curSpellWord],
      );
    }
  };

  const handleNextSpelling = () => {
    if (!activeSpellPool.length) return;
    if (onlyWrongRound) {
      if (sessionWrongWords.length === 0) {
        setOnlyWrongRound(false);
        return;
      }
      setWrongIdx((i) => (i + 1) % Math.max(1, sessionWrongWords.length));
      setTyped('');
      setSpellStatus('idle');
      setShowHint(false);
    } else {
      const next = safeIdx + 1 >= activeSpellPool.length ? 0 : safeIdx + 1;
      setCursorForTheme(next);
    }
  };

  const handlePrevSpelling = () => {
    if (!activeSpellPool.length) return;
    if (onlyWrongRound) {
      setWrongIdx((i) => (i - 1 + activeSpellPool.length) % activeSpellPool.length);
    } else {
      const prev = safeIdx - 1 < 0 ? activeSpellPool.length - 1 : safeIdx - 1;
      setCursorForTheme(prev);
    }
  };

  const spellingDiff =
    spellStatus === 'wrong' && curSpellWord
      ? computeSpellingDiff(typed, curSpellWord.w)
      : [];

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-24 pt-4 md:pb-12 md:pt-6">
      {/* Header Card */}
      <div className="duo-card flex flex-col justify-between gap-4 bg-gradient-to-r from-[#E7FAD6] via-[#FFFFFF] to-[#EBF7FF] p-5 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#58CC02] px-2.5 py-0.5 text-[11px] font-black text-white">
            <BookOpen className="h-3 w-3" /> 雅思全能词库
          </span>
          <h1 className="mt-1.5 text-xl font-black text-[#1E293B] md:text-2xl">
            {loading && words.length <= 120
              ? '正在载入 5,540 词全库…'
              : `${words.length.toLocaleString()} 个雅思词 · 真经 22 章全整合`}
          </h1>
          <p className="mt-0.5 text-xs font-bold text-[#64748B] md:text-sm">
            已掌握 {masteredCount} 词 · 切换题材与拼写进度自动记忆保存
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setViewMode(viewMode === 'cards' ? 'spelling' : 'cards');
            }}
            className={`duo-btn px-4 py-2.5 text-sm ${
              viewMode === 'spelling' ? 'duo-btn-blue' : 'duo-btn-outline'
            }`}
          >
            {viewMode === 'spelling' ? (
              <>
                <LayoutGrid className="h-4 w-4" /> 返回闪卡列表
              </>
            ) : (
              <>
                <Keyboard className="h-4 w-4 text-[#1899D6]" /> 拼写模式
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onStartThemeQuiz(theme)}
            className="duo-btn duo-btn-green shrink-0 px-5 py-2.5 text-sm"
          >
            <Play className="h-4 w-4 fill-white" />
            {theme === '全部' ? '随机 8 词闯关' : `闯关「${theme}」`}
          </button>
        </div>
      </div>

      {/* Unified Controls Bar: Theme Dropdown + Search + Status Filter */}
      <div className="duo-card space-y-3 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[260px_1fr]">
          {/* Theme Dropdown Menu */}
          <div className="relative">
            <label htmlFor="vocab-theme-select" className="sr-only">
              选择题材模块
            </label>
            <select
              id="vocab-theme-select"
              value={allThemes.includes(theme) ? theme : '全部'}
              onChange={(e) => handleSelectTheme(e.target.value)}
              className="w-full appearance-none rounded-2xl border-2 border-[#BBE7FF] bg-[#F2FAFF] py-3 pl-4 pr-10 text-sm font-black text-[#117EB5] outline-none transition hover:border-[#1CB0F6] focus:border-[#1CB0F6] focus:bg-white"
            >
              {allThemes.map((t) => (
                <option key={t} value={t}>
                  {t === '全部' ? `📚 全部题材 (${themeCounts[t] || 0} 词)` : `📖 ${t} (${themeCounts[t] || 0} 词)`}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 stroke-[2.8] text-[#1899D6]" />
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(40);
              }}
              placeholder="在当前题材中搜索英文单词、中文释义或词根拓展…"
              className="w-full rounded-2xl border-2 border-[#E2E8F0] bg-[#F8FAFC] py-3 pl-10 pr-10 text-sm font-bold text-[#1E293B] outline-none transition focus:border-[#1CB0F6] focus:bg-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setVisibleCount(40);
                }}
                aria-label="清空搜索"
                className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#E2E8F0] text-[#475569] hover:bg-[#CBD5E1]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Status Filter Chips + Current Count */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: '全部单词' },
                { id: 'unmastered', label: '未掌握' },
                { id: 'review', label: '待复习/易错' },
                { id: 'starred', label: '★ 已收藏' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => handleSelectStatus(f.id)}
                className={`rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold transition ${
                  statusFilter === f.id
                    ? 'border-[#58CC02] bg-[#E7FAD6] text-[#2D6A00]'
                    : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-xs font-extrabold text-[#64748B]">
            当前筛选：<strong className="text-[#1E293B]">{filtered.length}</strong> 词
          </span>
        </div>
      </div>

      {loading && (
        <div className="duo-card p-6 text-center text-sm font-bold text-[#64748B]">
          正在加载完整 5,540 词库…
        </div>
      )}

      {!loading && loadError && onRetryLoad && (
        <div className="duo-card flex flex-wrap items-center justify-between gap-3 border-[#FFB8BA] bg-[#FFF5F5] p-4">
          <span className="text-xs font-extrabold text-[#B91C1C]">
            完整 5,540 词库加载未完成，当前暂显示 120 个核心预览词。
          </span>
          <button
            type="button"
            onClick={onRetryLoad}
            className="duo-btn duo-btn-red px-4 py-2 text-xs"
          >
            点击重试加载
          </button>
        </div>
      )}

      {/* ==================== SPELLING MODE ==================== */}
      {viewMode === 'spelling' ? (
        <section className="mx-auto max-w-2xl space-y-4">
          {!curSpellWord ? (
            <div className="duo-card py-12 text-center">
              <Sparkles className="mx-auto h-9 w-9 text-[#CBD5E1]" />
              <p className="mt-2 text-sm font-black text-[#475569]">
                当前筛选下暂无可拼写单词
              </p>
              <p className="mt-1 text-xs font-bold text-[#94A3B8]">
                请切换上方下拉菜单题材或把状态改为「全部单词」。
              </p>
              {onlyWrongRound && (
                <button
                  type="button"
                  onClick={() => setOnlyWrongRound(false)}
                  className="duo-btn duo-btn-green mt-4 px-5 py-2.5 text-xs"
                >
                  返回本主题全部词
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Progress & Session Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#DDF4FF] px-3 py-1 text-xs font-black text-[#117EB5]">
                    {onlyWrongRound ? '错词重拼' : theme} · 第 {safeIdx + 1} / {activeSpellPool.length} 词
                  </span>
                  {sessionTotalCount > 0 && (
                    <span className="text-xs font-extrabold text-[#46A302]">
                      本轮对 {sessionRightCount}/{sessionTotalCount}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSpellAccent((a) => (a === 'en-GB' ? 'en-US' : 'en-GB'))}
                    className="rounded-xl border-2 border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-black text-[#1899D6]"
                  >
                    {spellAccent === 'en-GB' ? 'UK 英音' : 'US 美音'}
                  </button>
                  {safeIdx > 0 && !onlyWrongRound && (
                    <button
                      type="button"
                      onClick={() => setCursorForTheme(0)}
                      className="rounded-xl border-2 border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#64748B] hover:text-[#1E293B]"
                    >
                      从头开始
                    </button>
                  )}
                </div>
              </div>

              <div className="h-2.5 overflow-hidden rounded-full bg-[#E2E8F0]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#1CB0F6] to-[#58CC02] transition-all duration-300"
                  style={{
                    width: `${Math.max(2, Math.round(((safeIdx + 1) / Math.max(1, activeSpellPool.length)) * 100))}%`,
                  }}
                />
              </div>

              {/* Spelling Card */}
              <div className="duo-card space-y-5 p-6 text-center">
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-[#F1F5F9] px-2.5 py-1 text-[11px] font-extrabold text-[#64748B]">
                    {curSpellWord.t} · {curSpellWord.p || 'word'} · {curSpellWord.w.length} 字母
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleStar(curSpellWord.w.toLowerCase())}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FFF8DC] px-2.5 py-1 text-xs font-extrabold text-[#8A6D00]"
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        progress.wordProgress[curSpellWord.w.toLowerCase()]?.starred
                          ? 'fill-[#FFC800] text-[#FFC800]'
                          : 'text-[#B8860B]'
                      }`}
                    />
                    {progress.wordProgress[curSpellWord.w.toLowerCase()]?.starred ? '已收藏' : '收藏'}
                  </button>
                </div>

                {/* Audio Controls */}
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      playWordAudio(curSpellWord.w, {
                        accent: spellAccent,
                        rate: progress.settings.speechRate,
                      })
                    }
                    className="duo-btn duo-btn-blue h-16 w-16 rounded-3xl"
                    aria-label="播放发音"
                  >
                    <Volume2 className="h-8 w-8" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      playWordAudio(curSpellWord.w, { accent: spellAccent, rate: 0.72 })
                    }
                    className="duo-btn duo-btn-outline h-12 w-12 rounded-2xl"
                    aria-label="慢速播放"
                  >
                    <Turtle className="h-5 w-5 text-[#1899D6]" />
                  </button>
                </div>

                {/* Meaning + Masked Context Sentence */}
                <div>
                  <h2 className="text-xl font-black text-[#1E293B] md:text-2xl">{curSpellWord.m}</h2>
                  {(curSpellWord.uk || curSpellWord.us) && (
                    <div className="mt-1 text-xs font-bold text-[#94A3B8]">
                      /{spellAccent === 'en-US' ? curSpellWord.us || curSpellWord.uk : curSpellWord.uk || curSpellWord.us}/
                    </div>
                  )}
                  {curSpellWord.ex && (
                    <p className="mt-2.5 rounded-xl bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#475569]">
                      语境：{spellStatus === 'idle' ? maskWordInSentence(curSpellWord.ex, curSpellWord.w) : curSpellWord.ex}
                    </p>
                  )}
                </div>

                {/* Spelling Input */}
                <input
                  ref={spellInputRef}
                  type="text"
                  value={typed}
                  readOnly={spellStatus !== 'idle'}
                  onChange={(e) => setTyped(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (spellStatus === 'idle') handleCheckSpelling();
                      else handleNextSpelling();
                    } else if (e.key === 'Tab') {
                      e.preventDefault();
                      playWordAudio(curSpellWord.w, {
                        accent: spellAccent,
                        rate: progress.settings.speechRate,
                      });
                    }
                  }}
                  placeholder="听音或看释义，输入英文单词拼写…"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className={`w-full rounded-2xl border-2 px-5 py-4 text-center text-2xl font-black tracking-wide outline-none transition ${
                    spellStatus === 'correct'
                      ? 'border-[#58CC02] bg-[#E7FAD6] text-[#2D6A00]'
                      : spellStatus === 'wrong'
                        ? 'border-[#FF4B4B] bg-[#FFF0F0] text-[#B91C1C]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#1E293B] focus:border-[#1CB0F6] focus:bg-white'
                  }`}
                />

                {/* Hint */}
                {spellStatus === 'idle' && (
                  <div className="flex items-center justify-between text-xs font-bold text-[#94A3B8]">
                    <button
                      type="button"
                      onClick={() => setShowHint(true)}
                      className="inline-flex items-center gap-1 font-extrabold text-[#D97706] hover:underline"
                    >
                      <Lightbulb className="h-4 w-4" />
                      {showHint
                        ? `提示：${curSpellWord.w[0]}${'_'.repeat(Math.max(1, curSpellWord.w.length - 2))}${curSpellWord.w.length > 1 ? curSpellWord.w[curSpellWord.w.length - 1] : ''}`
                        : '首尾字母提示'}
                    </button>
                    <span className="hidden sm:inline">Enter 检查/下一词 · Tab 重听</span>
                  </div>
                )}

                {/* Instant Feedback */}
                {spellStatus === 'correct' && (
                  <div className="animate-pop space-y-2 rounded-2xl bg-[#D7FFB8] p-4 text-left">
                    <div className="flex items-center gap-2 text-base font-black text-[#2D6A00]">
                      <CheckCircle2 className="h-5 w-5" /> 拼写正确！掌握度 +1，+3 XP
                    </div>
                    <MorphemeCard word={curSpellWord.w} compact />
                    {curSpellWord.syn && curSpellWord.syn.length > 0 && (
                      <div className="mt-1 text-xs font-bold text-[#2D6A00]/90">
                        同义替换：{curSpellWord.syn.join(' / ')}
                      </div>
                    )}
                    {curSpellWord.ext && (
                      <div className="mt-1 text-xs font-bold text-[#2D6A00]/90">拓展：{curSpellWord.ext}</div>
                    )}
                  </div>
                )}

                {spellStatus === 'wrong' && (
                  <div className="animate-pop space-y-2 rounded-2xl bg-[#FFDFE0] p-4 text-left">
                    <div className="flex items-center gap-2 text-sm font-black text-[#B91C1C]">
                      <XCircle className="h-5 w-5" /> 逐字母对比（红=写错/多余，橙下划线=漏写）：
                    </div>
                    {spellingDiff.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {spellingDiff.map((cell, ci) => (
                          <span
                            key={ci}
                            className={`inline-flex h-8 min-w-[24px] items-center justify-center rounded-lg px-1.5 font-mono text-base font-black ${
                              cell.status === 'ok'
                                ? 'bg-[#D7FFB8] text-[#2D6A00]'
                                : cell.status === 'missing'
                                  ? 'bg-[#FFF0B3] text-[#8A6D00] underline decoration-2'
                                  : 'bg-[#FFB8BA] text-[#991B1B] line-through'
                            }`}
                          >
                            {cell.char}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="mt-2 text-base font-black text-[#2D6A00]">
                      正确拼写：{curSpellWord.w}
                    </div>
                    <MorphemeCard word={curSpellWord.w} compact />
                    {curSpellWord.exCn && (
                      <div className="mt-0.5 text-xs font-bold text-[#7F1D1D]">{curSpellWord.exCn}</div>
                    )}
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handlePrevSpelling}
                    className="duo-btn duo-btn-outline px-3.5 py-3 text-xs"
                  >
                    上一词
                  </button>
                  {spellStatus === 'idle' ? (
                    <>
                      <button
                        type="button"
                        onClick={handleRevealSpelling}
                        className="duo-btn duo-btn-outline px-4 py-3 text-xs"
                      >
                        看答案
                      </button>
                      <button
                        type="button"
                        disabled={!typed.trim()}
                        onClick={handleCheckSpelling}
                        className="duo-btn duo-btn-green flex-1 py-3 text-sm"
                      >
                        提交检查
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleNextSpelling}
                      className={`duo-btn flex-1 py-3 text-sm ${
                        spellStatus === 'wrong' ? 'duo-btn-red' : 'duo-btn-green'
                      }`}
                    >
                      下一个词 →
                    </button>
                  )}
                </div>

                {sessionWrongWords.length > 0 && !onlyWrongRound && (
                  <div className="border-t-2 border-[#F1F5F9] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyWrongRound(true);
                        setWrongIdx(0);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-black text-[#DC2626] hover:underline"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> 只重拼本轮错词（{sessionWrongWords.length} 个）
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      ) : (
        /* ==================== FLASHCARD GRID MODE ==================== */
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.slice(0, visibleCount).map((word) => {
              const wp = progress.wordProgress[word.w.toLowerCase()];
              const starred = Boolean(wp?.starred);
              const mastery = wp?.mastery || 0;
              return (
                <article
                  key={word.id}
                  onClick={() => {
                    setFlashWord(word);
                    setFlipped(false);
                    speakText(word.w, { accent: progress.settings.accent, rate: progress.settings.speechRate });
                  }}
                  className="duo-card group flex cursor-pointer flex-col justify-between p-4 transition hover:border-[#1CB0F6] hover:bg-[#FCFEFF]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-black text-[#1E293B] group-hover:text-[#1899D6]">
                          {word.w}
                        </h3>
                        <div className="flex items-center gap-2 text-xs font-bold text-[#888888]">
                          <span>{word.p}</span>
                          {(word.uk || word.us) && (
                            <span>/{progress.settings.accent === 'en-US' ? word.us || word.uk : word.uk || word.us}/</span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakText(word.w, { accent: progress.settings.accent, rate: progress.settings.speechRate });
                          }}
                          aria-label={`朗读 ${word.w}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#1CB0F6] hover:bg-[#DDF4FF]"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleStar(word.w.toLowerCase());
                          }}
                          aria-label={`收藏 ${word.w}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#FFC800] hover:bg-[#FFF5CC]"
                        >
                          <Star className={`h-4 w-4 ${starred ? 'fill-[#FFC800]' : 'text-[#CCCCCC]'}`} />
                        </button>
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm font-bold text-[#444444]">{word.m}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="rounded-lg bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-bold text-[#64748B]">
                      {word.t}
                    </span>
                    <div className="flex gap-1" title={`掌握度 ${mastery}/3`}>
                      {[0, 1, 2].map((lvl) => (
                        <span
                          key={lvl}
                          className={`h-2 w-2 rounded-full ${
                            mastery > lvl ? 'bg-[#58CC02]' : 'bg-[#E5E5E5]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {filtered.length === 0 && (
            <div className="duo-card py-12 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-[#CCCCCC]" />
              <p className="mt-2 text-sm font-bold text-[#777777]">没有找到匹配的单词，换个题材或关键词试试吧。</p>
            </div>
          )}

          {filtered.length > visibleCount && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 60)}
                className="duo-btn duo-btn-outline px-8 py-3 text-sm"
              >
                加载更多（剩余 {filtered.length - visibleCount} 词）
              </button>
            </div>
          )}
        </>
      )}

      {/* Interactive Flashcard Modal */}
      {flashWord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setFlashWord(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop w-full max-w-md rounded-3xl border-2 border-[#E5E5E5] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#DDF4FF] px-3 py-1 text-xs font-black text-[#1899D6]">
                {flashWord.t} · 闪卡复习
              </span>
              <button
                type="button"
                onClick={() => setFlashWord(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#999999] hover:bg-[#F3F4F6]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div
              onClick={() => setFlipped((f) => !f)}
              className="mt-5 cursor-pointer rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F9FA] p-6 text-center transition hover:border-[#1CB0F6]"
            >
              <div className="text-3xl font-black text-[#1E293B]">{flashWord.w}</div>
              <div className="mt-1 text-sm font-bold text-[#777777]">
                {flashWord.p}
                {(flashWord.uk || flashWord.us) && (
                  <> /{progress.settings.accent === 'en-US' ? flashWord.us || flashWord.uk : flashWord.uk || flashWord.us}/</>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakText(flashWord.w, { accent: progress.settings.accent, rate: progress.settings.speechRate });
                }}
                className="duo-btn duo-btn-blue mx-auto mt-4 px-4 py-2 text-xs"
              >
                <Volume2 className="h-4 w-4" /> 播放发音
              </button>

              <div className="mt-4">
                <MorphemeCard word={flashWord.w} compact />
              </div>

              {flipped ? (
                <div className="mt-5 space-y-3 border-t-2 border-[#E5E5E5] pt-4 text-left">
                  <div className="text-base font-black text-[#3B8800]">{flashWord.m}</div>
                  {flashWord.ex && (
                    <div className="rounded-xl bg-white p-3 text-sm font-semibold text-[#3C3C3C]">
                      <p>{flashWord.ex}</p>
                      {flashWord.exCn && (
                        <p className="mt-1 text-xs font-bold text-[#777777]">{flashWord.exCn}</p>
                      )}
                    </div>
                  )}
                  {flashWord.syn && flashWord.syn.length > 0 && (
                    <div className="text-xs font-bold text-[#555555]">
                      <span className="text-[#1899D6]">同近义词：</span>
                      {flashWord.syn.join(' · ')}
                    </div>
                  )}
                  {flashWord.ext && (
                    <div className="rounded-xl bg-[#F0FDE4] px-3 py-2 text-xs font-bold text-[#3B8800]">
                      拓展：{flashWord.ext}
                    </div>
                  )}
                  {flashWord.ph && flashWord.ph.length > 0 && (
                    <div className="space-y-1 text-xs font-bold text-[#555555]">
                      <span className="text-[#A560E8]">高频搭配：</span>
                      {flashWord.ph.map(([en, cn]) => (
                        <div key={en}>
                          • {en} — {cn}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-6 flex items-center justify-center gap-1.5 text-xs font-extrabold text-[#1CB0F6]">
                  <RotateCw className="h-3.5 w-3.5" /> 点击卡片翻面查看释义、例句与同义词
                </div>
              )}
            </div>

            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => onToggleStar(flashWord.w.toLowerCase())}
                className="duo-btn duo-btn-outline flex-1 py-3 text-sm"
              >
                <Star
                  className={`h-4 w-4 ${
                    progress.wordProgress[flashWord.w.toLowerCase()]?.starred
                      ? 'fill-[#FFC800] text-[#FFC800]'
                      : 'text-[#AAAAAA]'
                  }`}
                />
                {progress.wordProgress[flashWord.w.toLowerCase()]?.starred ? '已收藏' : '收藏'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const t = flashWord.t;
                  setFlashWord(null);
                  onStartThemeQuiz(t);
                }}
                className="duo-btn duo-btn-green flex-1 py-3 text-sm"
              >
                练习本主题
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
