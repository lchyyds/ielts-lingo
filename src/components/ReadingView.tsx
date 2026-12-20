import { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, FileSearch, FileText, Play, Search, Volume2 } from 'lucide-react';
import { READING_PASSAGES } from '../data/reading';
import reading538Data from '../data/reading538.json';
import { ExerciseItem, ReadingPassage, UserProgress } from '../types';
import { speakText } from '../utils/audio';
import { buildReading538Session, Reading538Category } from '../utils/exerciseBuilder';

interface ReadingViewProps {
  progress: UserProgress;
  onStartPassage: (passage: ReadingPassage) => void;
  onStartCustomQuiz: (title: string, subtitle: string, items: ExerciseItem[], xpReward: number) => void;
}

export function ReadingView({ progress, onStartPassage, onStartCustomQuiz }: ReadingViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeGloss, setActiveGloss] = useState<string | null>(null);
  const [show538, setShow538] = useState(false);
  const [catIdx, setCatIdx] = useState(0);
  const [q538, setQ538] = useState('');
  const [topicFilter, setTopicFilter] = useState('全部');

  const allTopics = useMemo(
    () => ['全部', ...Array.from(new Set(READING_PASSAGES.map((p) => p.topic)))],
    [],
  );
  const visiblePassages = useMemo(
    () => (topicFilter === '全部' ? READING_PASSAGES : READING_PASSAGES.filter((p) => p.topic === topicFilter)),
    [topicFilter],
  );

  const r538 = reading538Data as Reading538Category[];
  const activeCat = r538[catIdx] || r538[0];
  const filtered538 = useMemo(() => {
    const q = q538.trim().toLowerCase();
    const list = activeCat?.words || [];
    if (!q) return list;
    return list.filter(
      (x) =>
        x.word.toLowerCase().includes(q) ||
        x.meaning.toLowerCase().includes(q) ||
        x.synonyms.some((s) => s.toLowerCase().includes(q)),
    );
  }, [activeCat, q538]);

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-24 pt-4 md:pb-12 md:pt-6">
      <div className="duo-card bg-gradient-to-r from-[#F4E8FF] to-[#FFFFFF] p-5">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#CE82FF] px-2.5 py-0.5 text-[11px] font-black text-white">
          <FileText className="h-3 w-3" /> 雅思学术阅读挑战
        </span>
        <h1 className="mt-1.5 text-xl font-black text-[#2B2B2B] md:text-2xl">
          T/F/NG · 单选 · 段落标题 · 原文填空
        </h1>
        <p className="mt-0.5 text-xs font-bold text-[#666666] md:text-sm">
          每篇配有生词点读释义；答题后自动高亮定位段落与证据原句，直击雅思阅读得分关键。
        </p>
      </div>

      {/* Integrated 阅读 538 核心考点词 */}
      <section className="duo-card overflow-hidden border-[#E9D5FF] bg-gradient-to-r from-[#FAF5FF] to-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#A560E8] px-2.5 py-0.5 text-[11px] font-black text-white">
              <FileSearch className="h-3 w-3" /> 阅读 538 考点词
            </span>
            <h2 className="mt-1.5 text-lg font-black text-[#1E293B]">
              3 大优先级 · 376 组核心考点词及同义词链
            </h2>
            <p className="text-xs font-bold text-[#64748B]">
              按考察概率分级训练（第 1 类 90% 概率必考），无缝衔接下方真题风学术阅读。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShow538((v) => !v)}
              className="duo-btn duo-btn-outline px-4 py-2.5 text-xs"
            >
              {show538 ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {show538 ? '收起词表' : '浏览 538 词表'}
            </button>
            <button
              type="button"
              onClick={() =>
                onStartCustomQuiz(
                  `阅读 538 · ${activeCat.title}`,
                  activeCat.define,
                  buildReading538Session(catIdx, 8),
                  30,
                )
              }
              className="duo-btn duo-btn-purple px-5 py-2.5 text-xs"
            >
              <Play className="h-3.5 w-3.5 fill-white" /> 刷{activeCat.title}
            </button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {r538.map((cat, idx) => (
            <button
              key={cat.title}
              type="button"
              onClick={() => setCatIdx(idx)}
              className={`rounded-xl border-2 px-3 py-1 text-xs font-extrabold transition ${
                catIdx === idx
                  ? 'border-[#A560E8] bg-[#F4E8FF] text-[#6E32B8]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC]'
              }`}
            >
              {cat.title} ({cat.words.length})
            </button>
          ))}
        </div>
        {show538 && (
          <div className="mt-3 space-y-3 border-t-2 border-[#F3E8FF] pt-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={q538}
                onChange={(e) => setQ538(e.target.value)}
                placeholder="搜索阅读考点词或同义词…"
                className="w-full rounded-xl border-2 border-[#E2E8F0] bg-white py-2 pl-9 pr-4 text-xs font-bold outline-none focus:border-[#A560E8]"
              />
            </div>
            <div className="grid max-h-96 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {filtered538.map((w) => (
                <div key={`${catIdx}-${w.id}`} className="rounded-xl border border-[#EDE9FE] bg-white p-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => speakText(w.word, { accent: progress.settings.accent })}
                      className="text-sm font-black text-[#1E293B] hover:text-[#7E3AF2]"
                    >
                      {w.word}
                    </button>
                    <span className="ml-auto text-[10px] font-bold text-[#94A3B8]">{w.pos}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-bold text-[#475569]">{w.meaning}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {w.synonyms.slice(0, 5).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => speakText(s, { accent: progress.settings.accent })}
                        className="rounded-md bg-[#F4E8FF] px-1.5 py-0.5 text-[10px] font-bold text-[#6E32B8]"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Topic Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {allTopics.map((t) => {
          const count = t === '全部' ? READING_PASSAGES.length : READING_PASSAGES.filter((p) => p.topic === t).length;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTopicFilter(t)}
              className={`rounded-xl border-2 px-3.5 py-1.5 text-xs font-extrabold transition ${
                topicFilter === t
                  ? 'border-[#A560E8] bg-[#F4E8FF] text-[#6E32B8]'
                  : 'border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#F8FAFC]'
              }`}
            >
              {t} <span className="opacity-65">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {visiblePassages.map((passage) => {
          const isOpen = expandedId === passage.id;
          return (
            <article key={passage.id} className="duo-card flex flex-col justify-between p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#F4E8FF] px-2.5 py-0.5 text-[11px] font-black text-[#7E3AF2]">
                    {passage.topic}
                  </span>
                  <span className="rounded-full bg-[#FFF5CC] px-2.5 py-0.5 text-[11px] font-black text-[#B8860B]">
                    Band {passage.band}
                  </span>
                  <span className="ml-auto text-[11px] font-extrabold text-[#999999]">
                    约 {passage.readTime}
                  </span>
                </div>
                <h2 className="mt-2.5 text-lg font-black text-[#2B2B2B]">{passage.titleCn}</h2>
                <p className="text-xs font-bold text-[#888888]">{passage.title}</p>
                <p className="mt-2 line-clamp-2 text-sm font-semibold leading-relaxed text-[#555555]">
                  {passage.paragraphs[0].text}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {passage.glossary.slice(0, 4).map((g) => (
                    <button
                      key={g.word}
                      type="button"
                      onClick={() => {
                        setActiveGloss(activeGloss === `${passage.id}-${g.word}` ? null : `${passage.id}-${g.word}`);
                        speakText(g.word, { accent: progress.settings.accent, rate: 0.92 });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#F4E8FF] px-2 py-1 text-[11px] font-bold text-[#6E32B8] hover:bg-[#E7D0FF]"
                    >
                      <Volume2 className="h-3 w-3" /> {g.word}
                    </button>
                  ))}
                </div>
                {passage.glossary.map(
                  (g) =>
                    activeGloss === `${passage.id}-${g.word}` && (
                      <div
                        key={g.word}
                        className="mt-2 rounded-xl bg-[#FFF8DC] px-3 py-1.5 text-xs font-bold text-[#5C3D00]"
                      >
                        {g.word} ({g.pos})：{g.meaning}
                      </div>
                    ),
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : passage.id)}
                  className="duo-btn duo-btn-outline px-4 py-2.5 text-xs"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  {isOpen ? '收起文章' : '先读原文'}
                  {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => onStartPassage(passage)}
                  className="duo-btn duo-btn-purple ml-auto px-5 py-2.5 text-xs"
                >
                  <Play className="h-3.5 w-3.5 fill-white" /> 开始闯关 ({passage.questions.length}题)
                </button>
              </div>

              {isOpen && (
                <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto rounded-2xl border border-[#E5D4FF] bg-[#FBF8FF] p-3.5 text-sm leading-relaxed text-[#333333]">
                  {passage.paragraphs.map((p) => (
                    <p key={p.label}>
                      <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#E7D0FF] text-xs font-black text-[#6E32B8]">
                        {p.label}
                      </span>
                      {p.text}
                    </p>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
