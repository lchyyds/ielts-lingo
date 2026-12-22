import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Keyboard,
  Languages,
  Play,
  RotateCcw,
  Turtle,
  Volume2,
  XCircle,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { DICTATION_PACKS, DictationEntry, DictationPack } from '../data/dictationPacks';
import { SENTENCE_DRILLS } from '../data/sentences';
import { LISTENING_LABS } from '../data/listening';
import listening179Data from '../data/listening179.json';
import reading538Data from '../data/reading538.json';
import writing100Data from '../data/writing100.json';
import spellingUKUSData from '../data/spellingUKUS.json';
import { ExerciseItem, UserProgress } from '../types';
import { playAudioUrl, playWordAudio, stopSpeech } from '../utils/audio';
import {
  checkAnswer,
  computeSpellingDiff,
  Listening179Item,
  normalizeText,
  Reading538Category,
  shuffle,
  Writing100Item,
} from '../utils/exerciseBuilder';

interface DictationSentence {
  id: string;
  en: string;
  cn: string;
  tip: string;
  badge: string;
  group: 'neural' | 'writing';
  audioUrl?: string;
}

const NEURAL_SENTENCES: DictationSentence[] = [
  ...SENTENCE_DRILLS.map((s) => ({
    id: s.id,
    en: s.en,
    cn: s.cn,
    tip: s.tip,
    badge: `Band ${s.band} 原声`,
    group: 'neural' as const,
    audioUrl: `${import.meta.env.BASE_URL}audio/sentences/${s.id}.mp3`,
  })),
  ...LISTENING_LABS.flatMap((lab) =>
    lab.lines.map((line, li) => ({
      id: `${lab.id}-l${li}`,
      en: line.text,
      cn: line.cn,
      tip: `${lab.part} · ${lab.titleCn}（${line.speaker}）`,
      badge: `${lab.part} 原声`,
      group: 'neural' as const,
      audioUrl: `${import.meta.env.BASE_URL}audio/listening/${lab.id}-${li}.mp3`,
    })),
  ),
];

const WRITING_SENTENCES: DictationSentence[] = (writing100Data as Writing100Item[]).map((s) => ({
  id: `w100-${s.no}`,
  en: s.book.replace(/[.,!?;:]+$/g, '').trim(),
  cn: s.cn,
  tip: s.alt ? `进阶表达：${s.alt}` : `句型结构：${s.group}`,
  badge: `写作100 · #${s.no}`,
  group: 'writing' as const,
}));

const ALL_DICTATION_SENTENCES: DictationSentence[] = [...NEURAL_SENTENCES, ...WRITING_SENTENCES];

interface ExtendedPack extends Omit<DictationPack, 'category'> {
  category: string;
  group: 'scene' | 'l179' | 'r538';
}

const ALL_DICTATION_PACKS: ExtendedPack[] = [
  ...DICTATION_PACKS.map((p) => ({ ...p, group: 'scene' as const })),
  {
    id: 'dict-l179',
    title: '听力 179 考点词听写本',
    subtitle: '高频同义替换原词全集（my-ielts）',
    category: '听力 179',
    color: '#1CB0F6',
    group: 'l179' as const,
    entries: (listening179Data as Listening179Item[]).map((item) => ({
      id: `l179-${item.index}`,
      word: item.word,
      cn: item.meaning,
      tip: item.replace.length ? `常见替换：${item.replace.slice(0, 3).join(' / ')}` : undefined,
    })),
  },
  ...(reading538Data as Reading538Category[]).map((cat, ci) => ({
    id: `dict-r538-${ci}`,
    title: `阅读 538 · ${cat.title}听写本`,
    subtitle: `${cat.define}（${cat.require}）`,
    category: '阅读 538',
    color: ci === 0 ? '#A560E8' : ci === 1 ? '#8B5CF6' : '#6366F1',
    group: 'r538' as const,
    entries: cat.words.map((w) => ({
      id: `r538-${ci}-${w.id}`,
      word: w.word,
      cn: w.meaning.split('；')[0],
      tip: w.synonyms.length ? `同义替换：${w.synonyms.slice(0, 3).join(' / ')}` : undefined,
    })),
  })),
];

const TOTAL_DICTATION_WORDS = ALL_DICTATION_PACKS.reduce((sum, p) => sum + p.entries.length, 0);

interface DictationViewProps {
  progress: UserProgress;
  onAddXp: (xp: number) => void;
  onAnswerResult: (item: ExerciseItem, isCorrect: boolean) => void;
}

type Mode = 'packs' | 'word-drill' | 'sentence-drill';

export function DictationView({ progress, onAddXp, onAnswerResult }: DictationViewProps) {
  const [mode, setMode] = useState<Mode>('packs');
  const [activePack, setActivePack] = useState<ExtendedPack | null>(null);
  const [packGroup, setPackGroup] = useState<'all' | 'scene' | 'l179' | 'r538'>('all');
  const [entries, setEntries] = useState<DictationEntry[]>([]);
  const [idx, setIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [wrongItems, setWrongItems] = useState<DictationEntry[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [rate, setRate] = useState(progress.settings.speechRate);
  const [accent, setAccent] = useState<'en-GB' | 'en-US'>(progress.settings.accent);
  const [showCnHint, setShowCnHint] = useState(true);
  const [finished, setFinished] = useState(false);

  // Sentence dictation mode state
  const [sentFilter, setSentFilter] = useState<'all' | 'neural' | 'writing'>('neural');
  const [sentIdx, setSentIdx] = useState(0);
  const [sentTyped, setSentTyped] = useState('');
  const [sentStatus, setSentStatus] = useState<'idle' | 'checked'>('idle');
  const [sentShowCn, setSentShowCn] = useState(true);
  const [showSpellingRef, setShowSpellingRef] = useState(false);

  const spellingRows = useMemo(
    () => spellingUKUSData as { uk: string; us: string; cn: string }[],
    [],
  );

  const activeSentences = useMemo(
    () =>
      sentFilter === 'all'
        ? ALL_DICTATION_SENTENCES
        : sentFilter === 'neural'
          ? NEURAL_SENTENCES
          : WRITING_SENTENCES,
    [sentFilter],
  );

  const visiblePacks = useMemo(
    () =>
      packGroup === 'all'
        ? ALL_DICTATION_PACKS
        : ALL_DICTATION_PACKS.filter((p) => p.group === packGroup),
    [packGroup],
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const curEntry = entries[idx];
  const curSent = activeSentences[sentIdx % Math.max(1, activeSentences.length)];

  useEffect(() => () => stopSpeech(), []);

  useEffect(() => {
    if (mode === 'word-drill' && curEntry && !finished) {
      playWordAudio(curEntry.word, { accent, rate });
      window.setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [mode, curEntry?.id, finished, accent]);

  const playCurrentSentence = (targetRate = rate) => {
    if (!curSent) return;
    if (curSent.audioUrl) {
      playAudioUrl(curSent.audioUrl, curSent.en, { accent, rate: targetRate });
    } else {
      playWordAudio(curSent.en, { accent, rate: targetRate });
    }
  };

  useEffect(() => {
    if (mode === 'sentence-drill' && curSent) {
      playCurrentSentence(rate);
      window.setTimeout(() => textareaRef.current?.focus(), 100);
    }
  }, [mode, curSent?.id]);

  const startPack = (pack: ExtendedPack, customEntries?: DictationEntry[]) => {
    setActivePack(pack);
    setEntries(customEntries || pack.entries);
    setIdx(0);
    setTyped('');
    setStatus('idle');
    setWrongItems([]);
    setCorrectCount(0);
    setFinished(false);
    setMode('word-drill');
  };

  const makeWordExercise = (entry: DictationEntry): ExerciseItem => ({
    id: `dict-word-${entry.word.toLowerCase().trim()}`,
    kind: 'vocab-spell',
    badge: `听写 · ${activePack?.title || '拼写'}`,
    prompt: entry.cn,
    promptSub: `共 ${entry.word.length} 个字母`,
    audioText: entry.word,
    audioAccent: accent,
    answer: entry.word,
    acceptedAnswers: [entry.word.toLowerCase()],
    hint: `首尾提示：${entry.word[0]}${'_'.repeat(Math.min(6, Math.max(2, entry.word.length - 2)))}${entry.word.length > 1 ? entry.word[entry.word.length - 1] : ''}`,
    explanation: `正确拼写：${entry.word}（${entry.cn}）${entry.tip ? `\n提示：${entry.tip}` : ''}`,
    sourceLabel: activePack?.title || '听写工坊',
  });

  const makeSentenceExercise = (sent: DictationSentence): ExerciseItem => ({
    id: `dict-sent-${sent.id}`,
    kind: 'listening-gap',
    badge: `听写 · ${sent.badge}`,
    prompt: `听音写句子：${sent.cn}`,
    promptSub: '请拼出完整英文句子',
    audioText: sent.en,
    audioUrl: sent.audioUrl,
    audioAccent: accent,
    answer: sent.en,
    acceptedAnswers: [sent.en],
    explanation: `参考原句：${sent.en}\n${sent.tip}`,
    sourceLabel: '听写工坊 · 逐句听写',
  });

  const checkWord = () => {
    if (!curEntry || status !== 'idle' || !typed.trim()) return;
    const exItem = makeWordExercise(curEntry);
    const ok = checkAnswer(exItem, typed);
    onAnswerResult(exItem, ok);
    if (ok) {
      setStatus('correct');
      setCorrectCount((c) => c + 1);
      onAddXp(3);
    } else {
      setStatus('wrong');
      setWrongItems((prev) => (prev.some((p) => p.id === curEntry.id) ? prev : [...prev, curEntry]));
    }
  };

  const nextWord = () => {
    if (idx + 1 >= entries.length) {
      setFinished(true);
      onAddXp(15);
    } else {
      setIdx((i) => i + 1);
      setTyped('');
      setStatus('idle');
    }
  };

  if (mode === 'word-drill' && activePack) {
    if (finished) {
      const acc = Math.round((correctCount / Math.max(1, entries.length)) * 100);
      return (
        <div className="mx-auto max-w-2xl px-4 pb-24 pt-6 md:pb-12">
          <div className="duo-card animate-pop p-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E7FAD6] text-[#46A302]">
              <Sparkles className="h-8 w-8" />
            </div>
            <h2 className="mt-3 text-2xl font-black text-[#2B2B2B]">听写完成！正确率 {acc}%</h2>
            <p className="mt-1 text-sm font-bold text-[#777777]">
              {activePack.title} · 答对 {correctCount}/{entries.length} 词
            </p>
            {wrongItems.length > 0 && (
              <div className="mt-5 rounded-2xl border-2 border-[#FFE0E0] bg-[#FFF8F8] p-4 text-left">
                <div className="mb-2 text-xs font-black text-[#C81E1E]">
                  本次错词（{wrongItems.length} 个，建议立即重听写）：
                </div>
                <div className="flex flex-wrap gap-2">
                  {wrongItems.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => playWordAudio(w.word, { accent, rate })}
                      className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-[#C81E1E] border border-[#FFCCCC]"
                    >
                      <Volume2 className="h-3.5 w-3.5" /> {w.word}（{w.cn}）
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              {wrongItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => startPack(activePack, wrongItems)}
                  className="duo-btn duo-btn-red flex-1 py-3.5 text-sm"
                >
                  <RotateCcw className="h-4 w-4" /> 只重练错词 ({wrongItems.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setMode('packs')}
                className="duo-btn duo-btn-green flex-1 py-3.5 text-sm"
              >
                返回听写本列表
              </button>
            </div>
          </div>
        </div>
      );
    }

    const diff = status === 'wrong' && curEntry ? computeSpellingDiff(typed, curEntry.word) : [];

    return (
      <div className="mx-auto max-w-2xl space-y-5 px-4 pb-24 pt-4 md:pb-12 md:pt-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setMode('packs');
            }}
            className="duo-btn duo-btn-outline px-4 py-2 text-xs"
          >
            ← 返回词本
          </button>
          <span className="text-xs font-black text-[#777777]">
            {activePack.title} · {idx + 1} / {entries.length}
          </span>
          <button
            type="button"
            onClick={() => setAccent((a) => (a === 'en-GB' ? 'en-US' : 'en-GB'))}
            className="rounded-xl border-2 border-[#E5E5E5] bg-white px-2.5 py-1.5 text-[11px] font-black text-[#1899D6]"
          >
            {accent === 'en-GB' ? 'UK 英音' : 'US 美音'}
          </button>
        </div>

        <div className="h-3 overflow-hidden rounded-full bg-[#E5E5E5]">
          <div
            className="h-full rounded-full bg-[#58CC02] transition-all duration-300"
            style={{ width: `${Math.round(((idx + (status !== 'idle' ? 1 : 0)) / entries.length) * 100)}%` }}
          />
        </div>

        <div className="duo-card space-y-5 p-6 text-center">
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => playWordAudio(curEntry.word, { accent, rate })}
              className="duo-btn duo-btn-blue h-20 w-20 rounded-3xl"
              aria-label="播放单词发音"
            >
              <Volume2 className="h-9 w-9" />
            </button>
            <button
              type="button"
              onClick={() => playWordAudio(curEntry.word, { accent, rate: 0.7 })}
              className="duo-btn duo-btn-outline h-14 w-14 rounded-2xl"
              aria-label="慢速播放"
            >
              <Turtle className="h-6 w-6 text-[#1899D6]" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-3 text-xs font-bold text-[#777777]">
            <button
              type="button"
              onClick={() => setShowCnHint((v) => !v)}
              className="rounded-lg bg-[#F1F5F9] px-2.5 py-1 hover:bg-[#E2E8F0]"
            >
              {showCnHint ? `释义：${curEntry.cn}` : '点击显示中文释义'}
            </button>
            <button
              type="button"
              onClick={() => setRate((r) => (r < 0.85 ? 0.96 : 0.75))}
              className="rounded-lg bg-[#F1F5F9] px-2.5 py-1 hover:bg-[#E2E8F0]"
            >
              语速：{rate < 0.85 ? '0.75x' : '常速'}
            </button>
          </div>

          <input
            ref={inputRef}
            type="text"
            value={typed}
            readOnly={status !== 'idle'}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (status === 'idle') checkWord();
                else nextWord();
              } else if (e.key === 'Tab') {
                e.preventDefault();
                playWordAudio(curEntry.word, { accent, rate });
              }
            }}
            placeholder="听到发音后，在这里敲出单词拼写…"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className={`w-full rounded-2xl border-2 px-5 py-4 text-center text-2xl font-black tracking-wide outline-none transition ${
              status === 'correct'
                ? 'border-[#58CC02] bg-[#E7FAD6] text-[#3B8800]'
                : status === 'wrong'
                  ? 'border-[#FF4B4B] bg-[#FFF0F0] text-[#C81E1E]'
                  : 'border-[#E5E5E5] bg-[#F7F9FA] text-[#2B2B2B] focus:border-[#1CB0F6] focus:bg-white'
            }`}
          />

          <p className="text-[11px] font-bold text-[#AFAFAF]">
            快捷键：Enter 提交 / 下一词 · Tab 重听发音
          </p>

          {status === 'correct' && (
            <div className="animate-pop rounded-2xl bg-[#D7FFB8] p-4 text-left">
              <div className="flex items-center gap-2 text-base font-black text-[#3B8800]">
                <CheckCircle2 className="h-5 w-5" /> 拼写完全正确！
              </div>
              <div className="mt-1 text-sm font-bold text-[#3B8800]/90">
                {curEntry.word} — {curEntry.cn}
                {curEntry.tip ? ` · ${curEntry.tip}` : ''}
              </div>
            </div>
          )}

          {status === 'wrong' && (
            <div className="animate-pop rounded-2xl bg-[#FFDFE0] p-4 text-left">
              <div className="flex items-center gap-2 text-base font-black text-[#C81E1E]">
                <XCircle className="h-5 w-5" /> 逐字母对比（红=写错/多余，橙下划线=漏写）：
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1">
                {diff.map((cell, i) => (
                  <span
                    key={i}
                    className={`inline-flex h-9 min-w-[26px] items-center justify-center rounded-lg px-1.5 font-mono text-base font-black ${
                      cell.status === 'ok'
                        ? 'bg-[#D7FFB8] text-[#3B8800]'
                        : cell.status === 'missing'
                          ? 'bg-[#FFF0B3] text-[#8A6D00] underline decoration-2'
                          : 'bg-[#FFB8BA] text-[#A31414] line-through'
                    }`}
                  >
                    {cell.char}
                  </span>
                ))}
              </div>
              <div className="mt-2 text-sm font-black text-[#3B8800]">
                正确拼写：{curEntry.word}（{curEntry.cn}）
              </div>
              <div className="mt-1 text-[11px] font-bold text-[#9F1239]">
                已自动收录到「错题本」，下次重练答对后会归档到「已攻克记录」。
              </div>
              {curEntry.tip && (
                <div className="mt-0.5 text-xs font-bold text-[#8A2C2C]">记忆提示：{curEntry.tip}</div>
              )}
            </div>
          )}

          <div className="flex gap-2.5">
            {status === 'idle' && (
              <button
                type="button"
                onClick={() => {
                  setStatus('wrong');
                  onAnswerResult(makeWordExercise(curEntry), false);
                  setWrongItems((prev) => (prev.some((p) => p.id === curEntry.id) ? prev : [...prev, curEntry]));
                }}
                className="duo-btn duo-btn-outline shrink-0 px-4 py-3.5 text-sm"
              >
                看答案
              </button>
            )}
            <button
              type="button"
              disabled={status === 'idle' && !typed.trim()}
              onClick={status === 'idle' ? checkWord : nextWord}
              className={`duo-btn flex-1 py-3.5 text-base ${
                status === 'wrong' ? 'duo-btn-red' : 'duo-btn-green'
              }`}
            >
              {status === 'idle' ? '提交批改' : idx + 1 >= entries.length ? '查看成绩' : '下一个词'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'sentence-drill' && curSent) {
    const userWords = normalizeText(sentTyped).split(' ').filter(Boolean);
    const targetWords = normalizeText(curSent.en).split(' ').filter(Boolean);
    const origWords = curSent.en.split(' ');
    const matchedCount = targetWords.filter((tw, i) => userWords[i] === tw).length;
    const accuracy = Math.round((matchedCount / Math.max(1, targetWords.length)) * 100);

    return (
      <div className="mx-auto max-w-3xl space-y-5 px-4 pb-24 pt-4 md:pb-12 md:pt-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setMode('packs');
            }}
            className="duo-btn duo-btn-outline px-4 py-2 text-xs"
          >
            ← 返回听写本
          </button>
          <span className="text-xs font-black text-[#777777]">
            逐句精听打字 · {(sentIdx % activeSentences.length) + 1} / {activeSentences.length}
          </span>
          <span className="rounded-full bg-[#FFF5CC] px-2.5 py-1 text-[11px] font-black text-[#B8860B]">
            {curSent.badge}
          </span>
        </div>

        {/* Sentence Source Filter */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'neural', label: `🎧 原声精听 MP3 (${NEURAL_SENTENCES.length}句)` },
              { id: 'writing', label: `✍️ 写作 100 句 (${WRITING_SENTENCES.length}句)` },
              { id: 'all', label: `全部句子 (${ALL_DICTATION_SENTENCES.length}句)` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setSentFilter(f.id);
                setSentIdx(0);
                setSentTyped('');
                setSentStatus('idle');
              }}
              className={`rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold transition ${
                sentFilter === f.id
                  ? 'border-[#1CB0F6] bg-[#DDF4FF] text-[#117EB5]'
                  : 'border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#F8FAFC]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="duo-card space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => playCurrentSentence(rate)}
                className="duo-btn duo-btn-blue px-5 py-2.5 text-sm"
              >
                <Play className="h-4 w-4 fill-white" /> 播放整句发音
              </button>
              <button
                type="button"
                onClick={() => playCurrentSentence(0.72)}
                className="duo-btn duo-btn-outline px-3.5 py-2.5 text-xs"
              >
                <Turtle className="h-4 w-4 text-[#1899D6]" /> 0.72x 慢速
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSentShowCn((v) => !v)}
              className="text-xs font-extrabold text-[#1899D6] hover:underline"
            >
              {sentShowCn ? '隐藏中文参考' : '显示中文参考'}
            </button>
          </div>

          {sentShowCn && (
            <div className="rounded-xl bg-[#F4FBFF] px-4 py-2.5 text-sm font-bold text-[#186A94]">
              {curSent.cn}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={3}
            value={sentTyped}
            readOnly={sentStatus === 'checked'}
            onChange={(e) => setSentTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (sentStatus === 'idle' && sentTyped.trim()) {
                  setSentStatus('checked');
                  onAnswerResult(makeSentenceExercise(curSent), accuracy === 100);
                  onAddXp(accuracy >= 80 ? 8 : 4);
                } else if (sentStatus === 'checked') {
                  setSentIdx((i) => (i + 1) % activeSentences.length);
                  setSentTyped('');
                  setSentStatus('idle');
                }
              }
            }}
            placeholder="听录音敲出完整英文句子（Enter 批改）…"
            className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F9FA] p-4 text-base font-bold text-[#2B2B2B] outline-none transition focus:border-[#1CB0F6] focus:bg-white"
          />

          {sentStatus === 'checked' && (
            <div className="animate-pop space-y-2.5 rounded-2xl border-2 border-[#DDF4FF] bg-[#F8FCFF] p-4">
              <div className="text-sm font-black text-[#1899D6]">
                逐词批改 · 准确度 {accuracy}%（绿=正确，红=拼错/漏词）
                {accuracy < 100 && (
                  <span className="ml-2 rounded-md bg-[#FFE8E8] px-2 py-0.5 text-[10px] font-black text-[#C81E1E]">
                    已收进错题本
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {origWords.map((ow, i) => {
                  const ok = normalizeText(userWords[i] || '') === normalizeText(ow);
                  return (
                    <span
                      key={i}
                      className={`rounded-lg px-2 py-1 text-sm font-extrabold ${
                        ok ? 'bg-[#D7FFB8] text-[#3B8800]' : 'bg-[#FFDFE0] text-[#C81E1E]'
                      }`}
                    >
                      {ow}
                    </span>
                  );
                })}
              </div>
              <p className="text-xs font-bold leading-relaxed text-[#555555]">💡 {curSent.tip}</p>
            </div>
          )}

          <div className="flex gap-2.5">
            {sentStatus === 'idle' ? (
              <button
                type="button"
                disabled={!sentTyped.trim()}
                onClick={() => {
                  setSentStatus('checked');
                  onAnswerResult(makeSentenceExercise(curSent), accuracy === 100);
                  onAddXp(accuracy >= 80 ? 8 : 4);
                }}
                className="duo-btn duo-btn-green flex-1 py-3.5 text-sm"
              >
                智能逐词批改
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSentTyped('');
                    setSentStatus('idle');
                    playCurrentSentence(rate);
                  }}
                  className="duo-btn duo-btn-outline flex-1 py-3.5 text-sm"
                >
                  <RotateCcw className="h-4 w-4" /> 再听写一遍
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSentIdx((i) => (i + 1) % activeSentences.length);
                    setSentTyped('');
                    setSentStatus('idle');
                  }}
                  className="duo-btn duo-btn-blue flex-1 py-3.5 text-sm"
                >
                  下一句 →
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-24 pt-4 md:pb-12 md:pt-6">
      <div className="duo-card flex flex-col justify-between gap-4 bg-gradient-to-r from-[#FFF0F0] to-[#FFF8E7] p-5 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FF4B4B] px-2.5 py-0.5 text-[11px] font-black text-white">
            <Keyboard className="h-3 w-3" /> 机考听写工坊（灵感参考爱听写）
          </span>
          <h1 className="mt-1.5 text-xl font-black text-[#2B2B2B] md:text-2xl">
            {ALL_DICTATION_PACKS.length} 本听写词本（{TOTAL_DICTATION_WORDS} 词）· {ALL_DICTATION_SENTENCES.length} 句听写
          </h1>
          <p className="mt-0.5 text-xs font-bold text-[#666666] md:text-sm">
            涵盖 10 大高频场景词本、听力 179、阅读 538，以及 78 句神经网络 MP3 原声精听 + 写作 100 句。
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const allEntries = ALL_DICTATION_PACKS.flatMap((p) => p.entries);
              startPack(
                {
                  id: 'random-15',
                  title: '全库随机 15 词抽测',
                  subtitle: '混合高频场景 + 179 + 538',
                  category: '随机综合',
                  color: '#58CC02',
                  group: 'scene',
                  entries: [],
                },
                shuffle(allEntries).slice(0, 15),
              );
            }}
            className="duo-btn duo-btn-green px-4 py-3 text-sm"
          >
            <Sparkles className="h-4 w-4" /> 随机 15 词
          </button>
          <button
            type="button"
            onClick={() => {
              setSentFilter('neural');
              setSentIdx(0);
              setSentTyped('');
              setSentStatus('idle');
              setMode('sentence-drill');
            }}
            className="duo-btn duo-btn-blue px-5 py-3 text-sm"
          >
            <Play className="h-4 w-4 fill-white" /> 逐句听写（{ALL_DICTATION_SENTENCES.length}句）
          </button>
        </div>
      </div>

      {/* Pack Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `全部词本 (${ALL_DICTATION_PACKS.length})` },
            { id: 'scene', label: `场景高频词 (${DICTATION_PACKS.length})` },
            { id: 'l179', label: '听力 179 (1)' },
            { id: 'r538', label: '阅读 538 (3)' },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setPackGroup(f.id)}
            className={`rounded-xl border-2 px-3.5 py-1.5 text-xs font-extrabold transition ${
              packGroup === f.id
                ? 'border-[#FF4B4B] bg-[#FFE8E8] text-[#C81E1E]'
                : 'border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#F8FAFC]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Integrated UK/US Spelling Convention Reference */}
      <section className="duo-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSpellingRef((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left"
        >
          <span className="flex items-center gap-2 text-sm font-black text-[#1E293B]">
            <Languages className="h-4 w-4 text-[#FF4B4B]" />
            英美拼写通用规范对照表（72 组 · 听写判分已自动兼容）
          </span>
          {showSpellingRef ? (
            <ChevronUp className="h-4 w-4 text-[#64748B]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#64748B]" />
          )}
        </button>
        {showSpellingRef && (
          <div className="max-h-72 overflow-y-auto border-t-2 border-[#F1F5F9]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#F8FAFC] font-black text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5">British 英式</th>
                  <th className="px-4 py-2.5">American 美式</th>
                  <th className="px-4 py-2.5">释义</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {spellingRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F8FCFF]">
                    <td className="px-4 py-2 font-extrabold text-[#1899D6]">
                      <span className="inline-flex items-center gap-1">
                        <Check className="h-3 w-3 text-[#58CC02]" />
                        {row.uk}
                      </span>
                    </td>
                    <td className="px-4 py-2 font-extrabold text-[#7E3AF2]">{row.us}</td>
                    <td className="px-4 py-2 font-bold text-[#475569]">{row.cn}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visiblePacks.map((pack) => (
          <article key={pack.id} className="duo-card flex flex-col justify-between p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-black text-white"
                  style={{ backgroundColor: pack.color }}
                >
                  {pack.category}
                </span>
                <span className="text-xs font-extrabold text-[#999999]">{pack.entries.length} 词</span>
              </div>
              <h2 className="mt-2.5 text-lg font-black text-[#2B2B2B]">{pack.title}</h2>
              <p className="mt-0.5 text-xs font-bold text-[#777777]">{pack.subtitle}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {pack.entries.slice(0, 4).map((e) => (
                  <span
                    key={e.id}
                    className="rounded-lg bg-[#F4F6F8] px-2 py-0.5 text-[11px] font-bold text-[#666666]"
                  >
                    {e.cn}
                  </span>
                ))}
                {pack.entries.length > 4 && (
                  <span className="rounded-lg bg-[#F4F6F8] px-2 py-0.5 text-[11px] font-bold text-[#999999]">
                    +{pack.entries.length - 4}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => startPack(pack)}
              className="duo-btn duo-btn-green mt-4 w-full py-2.5 text-sm"
            >
              <BookOpen className="h-4 w-4" /> 开始听写
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
