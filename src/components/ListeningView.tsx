import { useEffect, useMemo, useState } from 'react';
import { Headphones, Play, Search, Square, Turtle, Volume2, FileText, Repeat2, ChevronDown, ChevronUp } from 'lucide-react';
import { LISTENING_LABS } from '../data/listening';
import listening179Data from '../data/listening179.json';
import { ExerciseItem, ListeningLab, UserProgress } from '../types';
import { playDialogue, playListeningLine, speakText, stopSpeech } from '../utils/audio';
import { buildListening179Session, Listening179Item } from '../utils/exerciseBuilder';

interface ListeningViewProps {
  progress: UserProgress;
  onStartLab: (lab: ListeningLab) => void;
  onStartCustomQuiz: (title: string, subtitle: string, items: ExerciseItem[], xpReward: number) => void;
}

export function ListeningView({ progress, onStartLab, onStartCustomQuiz }: ListeningViewProps) {
  const [playingLabId, setPlayingLabId] = useState<string | null>(null);
  const [activeLineIdx, setActiveLineIdx] = useState(-1);
  const [openScriptId, setOpenScriptId] = useState<string | null>(null);
  const [showCn, setShowCn] = useState(true);
  const [rate, setRate] = useState(progress.settings.speechRate);
  const [show179, setShow179] = useState(false);
  const [q179, setQ179] = useState('');
  const [partFilter, setPartFilter] = useState<'全部' | 'Part 1' | 'Part 2' | 'Part 3' | 'Part 4'>('全部');

  const visibleLabs = useMemo(
    () => (partFilter === '全部' ? LISTENING_LABS : LISTENING_LABS.filter((l) => l.part === partFilter)),
    [partFilter],
  );

  const l179 = listening179Data as Listening179Item[];
  const filtered179 = useMemo(() => {
    const q = q179.trim().toLowerCase();
    if (!q) return l179;
    return l179.filter(
      (x) =>
        x.word.toLowerCase().includes(q) ||
        x.meaning.toLowerCase().includes(q) ||
        x.replace.some((r) => r.toLowerCase().includes(q)),
    );
  }, [l179, q179]);

  useEffect(() => () => stopSpeech(), []);

  const togglePlay = (lab: ListeningLab) => {
    if (playingLabId === lab.id) {
      stopSpeech();
      setPlayingLabId(null);
      setActiveLineIdx(-1);
      return;
    }
    setPlayingLabId(lab.id);
    playDialogue(lab.lines, {
      labId: lab.id,
      accent: lab.accent,
      rate,
      onLineChange: (i) => setActiveLineIdx(i),
      onComplete: () => {
        setPlayingLabId(null);
        setActiveLineIdx(-1);
      },
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-24 pt-4 md:pb-12 md:pt-6">
      <div className="duo-card flex flex-col justify-between gap-4 bg-gradient-to-r from-[#DDF4FF] to-[#FFFFFF] p-5 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#1CB0F6] px-2.5 py-0.5 text-[11px] font-black text-white">
            <Headphones className="h-3 w-3" /> 雅思听力实验室
          </span>
          <h1 className="mt-1.5 text-xl font-black text-[#2B2B2B] md:text-2xl">
            Part 1–4 真实场景 · 多角色英/美音精听
          </h1>
          <p className="mt-0.5 text-xs font-bold text-[#666666] md:text-sm">
            支持点句精听、倍速切换、双语原文与即时答题反馈，专门训练同义替换敏感度。
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRate((r) => (r < 0.85 ? 0.96 : r < 1.08 ? 1.15 : 0.75))}
          className="duo-btn duo-btn-outline shrink-0 px-4 py-2.5 text-xs"
        >
          <Turtle className="h-4 w-4 text-[#1899D6]" /> 语速：{rate.toFixed(2)}x
        </button>
      </div>

      {/* Integrated 听力 179 同义替换 */}
      <section className="duo-card overflow-hidden border-[#BBE7FF] bg-gradient-to-r from-[#F0FAFF] to-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#1CB0F6] px-2.5 py-0.5 text-[11px] font-black text-white">
              <Repeat2 className="h-3 w-3" /> 听力 179 同义替换
            </span>
            <h2 className="mt-1.5 text-lg font-black text-[#1E293B]">
              179 组雅思听力核心考点词 · 边查边闯关
            </h2>
            <p className="text-xs font-bold text-[#64748B]">
              已直接融入听力训练：覆盖 reserve/book、mandatory/compulsory 等高频录音替换。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShow179((v) => !v)}
              className="duo-btn duo-btn-outline px-4 py-2.5 text-xs"
            >
              {show179 ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {show179 ? '收起词表' : '查看全部 179 组'}
            </button>
            <button
              type="button"
              onClick={() =>
                onStartCustomQuiz('听力 179 同义替换特训', '题干原词 ↔ 录音同义替换', buildListening179Session(8), 30)
              }
              className="duo-btn duo-btn-blue px-5 py-2.5 text-xs"
            >
              <Play className="h-3.5 w-3.5 fill-white" /> 开始 179 闯关
            </button>
          </div>
        </div>
        {show179 && (
          <div className="mt-4 space-y-3 border-t-2 border-[#E0F2FE] pt-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={q179}
                onChange={(e) => setQ179(e.target.value)}
                placeholder="搜索原词、同义替换或中文…"
                className="w-full rounded-xl border-2 border-[#E2E8F0] bg-white py-2 pl-9 pr-4 text-xs font-bold outline-none focus:border-[#1CB0F6]"
              />
            </div>
            <div className="grid max-h-96 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {filtered179.map((item) => (
                <div key={item.index} className="rounded-xl border border-[#DCEAF5] bg-white p-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-black text-[#1899D6]">#{item.index}</span>
                    <button
                      type="button"
                      onClick={() => speakText(item.word, { accent: progress.settings.accent })}
                      className="text-sm font-black text-[#1E293B] hover:text-[#1899D6]"
                    >
                      {item.word}
                    </button>
                    <span className="ml-auto text-[11px] font-bold text-[#64748B]">{item.meaning}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.replace.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => speakText(r, { accent: progress.settings.accent })}
                        className="rounded-md bg-[#E7FAD6] px-1.5 py-0.5 text-[11px] font-bold text-[#3B8800] hover:bg-[#D7FFB8]"
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Part Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(['全部', 'Part 1', 'Part 2', 'Part 3', 'Part 4'] as const).map((p) => {
          const count = p === '全部' ? LISTENING_LABS.length : LISTENING_LABS.filter((l) => l.part === p).length;
          return (
            <button
              key={p}
              type="button"
              onClick={() => setPartFilter(p)}
              className={`rounded-xl border-2 px-3.5 py-1.5 text-xs font-extrabold transition ${
                partFilter === p
                  ? 'border-[#1CB0F6] bg-[#DDF4FF] text-[#117EB5]'
                  : 'border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#F8FAFC]'
              }`}
            >
              {p} <span className="opacity-65">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {visibleLabs.map((lab) => {
          const isPlaying = playingLabId === lab.id;
          const isOpen = openScriptId === lab.id;
          return (
            <article key={lab.id} className="duo-card flex flex-col justify-between p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#DDF4FF] px-2.5 py-0.5 text-[11px] font-black text-[#1899D6]">
                    {lab.part}
                  </span>
                  <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-bold text-[#64748B]">
                    {lab.topic}
                  </span>
                  <span className="rounded-full bg-[#FFF5CC] px-2.5 py-0.5 text-[11px] font-black text-[#B8860B]">
                    Band {lab.band}
                  </span>
                  <span className="ml-auto text-[11px] font-extrabold text-[#999999]">
                    {lab.accent === 'en-US' ? '美音 US' : '英音 UK'}
                  </span>
                </div>
                <h2 className="mt-2.5 text-lg font-black text-[#2B2B2B]">{lab.titleCn}</h2>
                <p className="text-xs font-bold text-[#888888]">{lab.title}</p>
                <p className="mt-2 text-sm font-semibold leading-relaxed text-[#555555]">{lab.summary}</p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => togglePlay(lab)}
                  className={`duo-btn px-4 py-2.5 text-xs ${
                    isPlaying ? 'duo-btn-red' : 'duo-btn-outline'
                  }`}
                >
                  {isPlaying ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-white" /> 停止试听
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-[#1899D6]" /> 试听音频
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setOpenScriptId(isOpen ? null : lab.id)}
                  className="duo-btn duo-btn-outline px-4 py-2.5 text-xs"
                >
                  <FileText className="h-3.5 w-3.5 text-[#666666]" /> {isOpen ? '收起原文' : '精听原文'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setPlayingLabId(null);
                    onStartLab(lab);
                  }}
                  className="duo-btn duo-btn-blue ml-auto px-5 py-2.5 text-xs"
                >
                  <Play className="h-3.5 w-3.5 fill-white" /> 开始答题 ({lab.questions.length}题)
                </button>
              </div>

              {isOpen && (
                <div className="mt-4 space-y-2 rounded-2xl border border-[#DDF4FF] bg-[#F7FCFF] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-[#1899D6]">点击任意句子单句复读</span>
                    <button
                      type="button"
                      onClick={() => setShowCn((v) => !v)}
                      className="text-[11px] font-extrabold text-[#777777] hover:text-[#1899D6]"
                    >
                      {showCn ? '隐藏中文' : '显示中文'}
                    </button>
                  </div>
                  {lab.lines.map((line, li) => (
                    <button
                      key={li}
                      type="button"
                      onClick={() => {
                        setPlayingLabId(lab.id);
                        setActiveLineIdx(li);
                        playListeningLine(lab.id, li, line.text, {
                          accent: lab.accent,
                          rate,
                          role: line.role,
                          onEnd: () => {
                            setPlayingLabId(null);
                            setActiveLineIdx(-1);
                          },
                        });
                      }}
                      className={`block w-full rounded-xl px-3 py-2 text-left text-xs leading-relaxed transition ${
                        isPlaying && activeLineIdx === li
                          ? 'bg-[#DDF4FF] ring-2 ring-[#1CB0F6]'
                          : 'bg-white hover:bg-[#EFF9FF]'
                      }`}
                    >
                      <span className="mr-1 font-black text-[#1899D6]">{line.speaker}:</span>
                      <span className="font-semibold text-[#3C3C3C]">{line.text}</span>
                      {showCn && <span className="mt-0.5 block font-bold text-[#888888]">{line.cn}</span>}
                    </button>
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
