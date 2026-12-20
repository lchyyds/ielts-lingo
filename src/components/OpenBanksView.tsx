import { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Headphones,
  Library,
  Play,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { DialogueLine, ExerciseItem, ReadingParagraph } from '../types';

interface OpenBankQuestion {
  id: string;
  type: 'tfng' | 'mcq' | 'gap';
  prompt: string;
  options?: string[];
  answer: string;
  acceptedAnswers?: string[];
  explanation: string;
}

export interface OpenBankEntry {
  id: string;
  kind: 'reading' | 'listening';
  source: string;
  sourceUrl: string;
  packTitle: string;
  band: string;
  title: string;
  partLabel: string;
  paragraphs?: ReadingParagraph[];
  audioUrl?: string;
  lines?: DialogueLine[];
  questions: OpenBankQuestion[];
}

interface OpenBanksViewProps {
  onStartQuiz: (title: string, subtitle: string, items: ExerciseItem[], xpReward: number) => void;
}

export function OpenBanksView({ onStartQuiz }: OpenBanksViewProps) {
  const [entries, setEntries] = useState<OpenBankEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [kindFilter, setKindFilter] = useState<'all' | 'reading' | 'listening'>('all');
  const [packFilter, setPackFilter] = useState('全部套卷');

  const loadBanks = () => {
    setLoading(true);
    setLoadError(false);
    import('../data/open_banks.json')
      .then((mod) => {
        const data = (mod.default ?? mod) as unknown as OpenBankEntry[];
        if (Array.isArray(data)) setEntries(data);
        else setLoadError(true);
      })
      .catch(() => {
        setLoadError(true);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadBanks();
  }, []);

  const packs = useMemo(() => {
    const base = kindFilter === 'all' ? entries : entries.filter((e) => e.kind === kindFilter);
    return ['全部套卷', ...Array.from(new Set(base.map((e) => e.packTitle)))];
  }, [entries, kindFilter]);

  const visible = useMemo(() => {
    return entries.filter((e) => {
      if (kindFilter !== 'all' && e.kind !== kindFilter) return false;
      if (packFilter !== '全部套卷' && e.packTitle !== packFilter) return false;
      return true;
    });
  }, [entries, kindFilter, packFilter]);

  const readingCount = entries.filter((e) => e.kind === 'reading').length;
  const listeningCount = entries.filter((e) => e.kind === 'listening').length;
  const totalQuestions = entries.reduce((sum, e) => sum + e.questions.length, 0);

  const launchBank = (entry: OpenBankEntry) => {
    const items: ExerciseItem[] = entry.questions.map((q) => ({
      id: `ob-${q.id}`,
      kind:
        entry.kind === 'reading'
          ? q.type === 'tfng'
            ? 'reading-tfng'
            : q.type === 'mcq'
              ? 'reading-mcq'
              : 'reading-gap'
          : q.type === 'gap'
            ? 'listening-gap'
            : 'listening-mcq',
      badge: `${entry.partLabel} · ${entry.band}`,
      prompt: q.prompt,
      promptSub: entry.title,
      passage: entry.paragraphs
        ? { title: entry.title, paragraphs: entry.paragraphs }
        : undefined,
      audioLines: entry.lines && entry.lines.length > 0 ? entry.lines : undefined,
      audioUrl: entry.audioUrl,
      audioAccent: 'en-US',
      options: q.options,
      answer: q.answer,
      acceptedAnswers: q.acceptedAnswers,
      explanation: q.explanation,
      sourceLabel: entry.source,
    }));
    onStartQuiz(
      `${entry.packTitle} · ${entry.partLabel}`,
      `${entry.title}（共 ${items.length} 题，来源：${entry.source}）`,
      items,
      Math.min(60, Math.max(25, items.length * 4)),
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-24 pt-4 md:pb-12 md:pt-6">
      <div className="duo-card overflow-hidden border-[#D5E6CB] bg-gradient-to-br from-[#EAF6FF] via-[#FFFFFF] to-[#F3FDE9] p-5 md:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0EA5E9] px-3 py-1 text-[11px] font-black text-white">
              <Library className="h-3.5 w-3.5" /> 开源公开模考题库
            </span>
            <h1 className="mt-2 text-xl font-black text-[#1E293B] md:text-2xl">
              {readingCount} 篇学术阅读 + {listeningCount} 段完整听力 · 共 {totalQuestions} 题
            </h1>
            <p className="mt-1 text-xs font-bold text-[#64748B] md:text-sm">
              已导入 GitHub 开源免版税全真风 JSON 题库（LuchoBazz/ielts-ai-dataset），涵盖 Band 7.0–9.0 难度，直接用多邻国即时反馈界面刷题！
            </p>
          </div>
          <a
            href="https://github.com/LuchoBazz/ielts-ai-dataset"
            target="_blank"
            rel="noopener noreferrer"
            className="duo-btn duo-btn-outline shrink-0 px-4 py-2.5 text-xs"
          >
            查看开源仓库 <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Kind & Pack Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `全部 (${entries.length})` },
              { id: 'reading', label: `阅读套题 (${readingCount})` },
              { id: 'listening', label: `听力套题 (${listeningCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setKindFilter(f.id);
                setPackFilter('全部套卷');
              }}
              className={`rounded-xl border-2 px-3.5 py-1.5 text-xs font-extrabold transition ${
                kindFilter === f.id
                  ? 'border-[#0EA5E9] bg-[#E0F2FE] text-[#0369A1]'
                  : 'border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#F8FAFC]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <select
          value={packFilter}
          onChange={(e) => setPackFilter(e.target.value)}
          className="rounded-xl border-2 border-[#E2E8F0] bg-white px-3 py-2 text-xs font-extrabold text-[#334155] outline-none focus:border-[#0EA5E9]"
        >
          {packs.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <div className="duo-card p-8 text-center text-sm font-bold text-[#64748B]">
          正在加载开源公开题库（226 道真题风模考题）…
        </div>
      )}

      {!loading && loadError && (
        <div className="duo-card flex flex-wrap items-center justify-between gap-3 border-[#FFB8BA] bg-[#FFF5F5] p-5">
          <span className="text-sm font-extrabold text-[#B91C1C]">开源题库加载失败，请检查网络后重试。</span>
          <button type="button" onClick={loadBanks} className="duo-btn duo-btn-red px-4 py-2 text-xs">
            重新加载
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {visible.map((entry) => {
          const isReading = entry.kind === 'reading';
          return (
            <article key={entry.id} className="duo-card flex flex-col justify-between p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black text-white ${
                      isReading ? 'bg-[#A560E8]' : 'bg-[#1CB0F6]'
                    }`}
                  >
                    {isReading ? <FileText className="h-3 w-3" /> : <Headphones className="h-3 w-3" />}
                    {isReading ? '阅读' : '听力'} · {entry.partLabel}
                  </span>
                  <span className="rounded-full bg-[#FFF5CC] px-2.5 py-0.5 text-[11px] font-black text-[#B45309]">
                    {entry.band}
                  </span>
                  <span className="ml-auto text-xs font-extrabold text-[#94A3B8]">
                    {entry.questions.length} 题
                  </span>
                </div>
                <div className="mt-2 text-[11px] font-extrabold text-[#64748B]">{entry.packTitle}</div>
                <h2 className="mt-0.5 text-base font-black leading-snug text-[#1E293B]">
                  {entry.title}
                </h2>
                {isReading && entry.paragraphs?.[0] && (
                  <p className="mt-2 line-clamp-2 text-xs font-semibold leading-relaxed text-[#64748B]">
                    {entry.paragraphs[0].text}
                  </p>
                )}
                {!isReading && entry.audioUrl && (
                  <div className="mt-3 rounded-xl bg-[#F0F9FF] p-2.5">
                    <div className="mb-1 flex items-center gap-1 text-[10px] font-black text-[#0369A1]">
                      <Sparkles className="h-3 w-3" /> 在线音频预览（GitHub 开源原音）
                    </div>
                    <audio controls preload="none" src={entry.audioUrl} className="h-8 w-full" />
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#94A3B8]">
                  <BookOpen className="h-3.5 w-3.5" /> {entry.source}
                </span>
                <button
                  type="button"
                  onClick={() => launchBank(entry)}
                  className={`duo-btn px-5 py-2.5 text-xs ${
                    isReading ? 'duo-btn-purple' : 'duo-btn-blue'
                  }`}
                >
                  <Play className="h-3.5 w-3.5 fill-white" /> 开始刷题
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
