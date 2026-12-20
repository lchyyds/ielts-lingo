import { useMemo } from 'react';
import {
  BookOpen,
  Check,
  FileSearch,
  FileText,
  Flame,
  Headphones,
  Infinity as InfinityIcon,
  Keyboard,
  MessageSquareText,
  PenTool,
  Repeat2,
  RotateCcw,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { LEARNING_PATH } from '../data/curriculum';
import { NavTab, PathLesson, UserProgress } from '../types';
import { OwlMascot } from './OwlMascot';

interface PathViewProps {
  progress: UserProgress;
  onStartLesson: (lesson: PathLesson) => void;
  onQuickDrill: (kind: 'vocab' | 'sentence' | 'paraphrase' | 'listening179' | 'reading538' | 'writing100' | 'mistakes') => void;
  onOpenTab: (tab: NavTab) => void;
}

function getLessonIcon(type: PathLesson['type']) {
  switch (type) {
    case 'vocab':
      return BookOpen;
    case 'sentence':
      return MessageSquareText;
    case 'dictation':
      return Keyboard;
    case 'writing100':
      return PenTool;
    case 'listening':
      return Headphones;
    case 'listening179':
      return Repeat2;
    case 'reading':
      return FileText;
    case 'reading538':
      return FileSearch;
    case 'paraphrase':
      return Repeat2;
    case 'boss':
      return Trophy;
  }
}

function DailyGoalRing({ pct }: { pct: number }) {
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, pct)) / 100) * c;
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 60 60">
        <circle cx="30" cy="30" r={r} fill="none" stroke="#E8EDF2" strokeWidth="6.5" />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke={pct >= 100 ? '#FFC800' : '#58CC02'}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22,1,0.36,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <Zap className="h-6 w-6 fill-[#FFC800] text-[#FF9600]" />
      </div>
    </div>
  );
}

export function PathView({
  progress,
  onStartLesson,
  onQuickDrill,
  onOpenTab,
}: PathViewProps) {
  const flatLessons = useMemo(() => LEARNING_PATH.flatMap((u) => u.lessons), []);
  const firstUncompletedId = useMemo(() => {
    const found = flatLessons.find((l) => !progress.completedLessons[l.id]);
    return found?.id ?? flatLessons[0].id;
  }, [flatLessons, progress.completedLessons]);

  const totalCompleted = Object.keys(progress.completedLessons).length;
  const dailyPct = Math.min(100, Math.round((progress.todayXp / progress.dailyGoalXp) * 100));

  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-4 md:pb-14 md:pt-6">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_316px]">
        {/* Winding Learning Path */}
        <div className="space-y-9">
          {/* Flagship Hero Banner */}
          <div className="duo-card relative overflow-hidden border-[#D5E6CB] bg-gradient-to-br from-[#EEFCE1] via-[#FFFFFF] to-[#E6F6FF] p-5 md:p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#58CC02] px-2.5 py-0.5 text-[11px] font-black text-white shadow-sm">
                    <Sparkles className="h-3 w-3" /> IELTSLingo 闯关版
                  </span>
                  <span className="text-xs font-extrabold text-[#64748B]">
                    已完成 {totalCompleted}/{flatLessons.length} 关
                  </span>
                </div>
                <h1 className="mt-2 text-xl font-black tracking-tight text-[#1E293B] md:text-2xl">
                  每天 10 分钟，听说读写全真冲刺
                </h1>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {[
                    { label: '5,540 词全库', bg: '#E7FAD6', fg: '#3B8800', onClick: () => onOpenTab('vocab') },
                    { label: '听力 179 替换', bg: '#DDF4FF', fg: '#117EB5', onClick: () => onQuickDrill('listening179') },
                    { label: '阅读 538 考点', bg: '#F4E8FF', fg: '#6E32B8', onClick: () => onQuickDrill('reading538') },
                    { label: '写作 100 句', bg: '#FFF4E0', fg: '#B45309', onClick: () => onQuickDrill('writing100') },
                    { label: '∞ 无限畅练', bg: '#E7FAD6', fg: '#2D6A00', onClick: () => onQuickDrill('vocab') },
                  ].map((pill) => (
                    <button
                      key={pill.label}
                      type="button"
                      onClick={pill.onClick}
                      className="rounded-full px-2.5 py-1 text-[11px] font-extrabold transition hover:brightness-95 active:scale-95"
                      style={{ backgroundColor: pill.bg, color: pill.fg }}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="hidden shrink-0 sm:block">
                <OwlMascot mood="study" size={78} className="animate-float drop-shadow-sm" />
              </div>
            </div>
          </div>

          {/* Mobile Daily Goal & Quick Vault Strip */}
          <div className="space-y-3 lg:hidden">
            <div className="duo-card flex items-center gap-3.5 p-3.5">
              <DailyGoalRing pct={dailyPct} />
              <div className="flex-1">
                <div className="flex items-center justify-between text-xs font-black">
                  <span className="text-[#1E293B]">今日目标进度</span>
                  <span className="text-[#58CC02]">{dailyPct}%</span>
                </div>
                <div className="mt-1 text-sm font-black text-[#475569]">
                  {progress.todayXp} / {progress.dailyGoalXp} XP
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E8EDF2]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#58CC02] to-[#89E219] transition-all duration-500"
                    style={{ width: `${dailyPct}%` }}
                  />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: '听写', icon: Keyboard, color: '#FF4B4B', bg: '#FFE8E8', fn: () => onOpenTab('dictation') },
                { label: '听力179', icon: Headphones, color: '#1899D6', bg: '#DDF4FF', fn: () => onQuickDrill('listening179') },
                { label: '阅读538', icon: FileSearch, color: '#7E3AF2', bg: '#F4E8FF', fn: () => onQuickDrill('reading538') },
                { label: '写作100', icon: PenTool, color: '#D97706', bg: '#FFF4E0', fn: () => onQuickDrill('writing100') },
              ].map((q) => {
                const Icon = q.icon;
                return (
                  <button
                    key={q.label}
                    type="button"
                    onClick={q.fn}
                    className="duo-card flex flex-col items-center gap-1 py-2.5 transition active:translate-y-0.5"
                  >
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-xl"
                      style={{ backgroundColor: q.bg, color: q.color }}
                    >
                      <Icon className="h-4 w-4 stroke-[2.5]" />
                    </span>
                    <span className="text-[11px] font-extrabold text-[#334155]">{q.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Winding Units */}
          {LEARNING_PATH.map((unit) => {
            const unitDone = unit.lessons.filter((l) => Boolean(progress.completedLessons[l.id])).length;
            const unitPct = Math.round((unitDone / unit.lessons.length) * 100);
            const stepH = 128;
            const svgH = Math.max(120, (unit.lessons.length - 1) * stepH + 90);
            const points = unit.lessons.map((l, idx) => ({
              x: 150 + l.nodeOffset,
              y: 44 + idx * stepH,
            }));
            const pathD = points
              .map((pt, i) => {
                if (i === 0) return `M ${pt.x} ${pt.y}`;
                const prev = points[i - 1];
                const midY = (prev.y + pt.y) / 2;
                return `C ${prev.x} ${midY}, ${pt.x} ${midY}, ${pt.x} ${pt.y}`;
              })
              .join(' ');

            return (
              <section key={unit.id} className="space-y-6">
                {/* Vibrant Gradient Unit Banner */}
                <div
                  className="relative overflow-hidden rounded-3xl p-5 text-white"
                  style={{
                    background: `linear-gradient(135deg, ${unit.color} 0%, ${unit.shadowColor} 100%)`,
                    boxShadow: `0 5px 0 ${unit.shadowColor}, 0 12px 24px -10px ${unit.shadowColor}80`,
                  }}
                >
                  <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/15" />
                  <div className="pointer-events-none absolute -bottom-10 right-16 h-24 w-24 rounded-full bg-white/10" />
                  <div className="relative flex items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-black/15 px-2.5 py-0.5 text-[10px] font-black tracking-widest uppercase">
                          {unit.badge}
                        </span>
                        <span className="text-xs font-extrabold opacity-90">
                          进度 {unitDone}/{unit.lessons.length}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-lg font-black md:text-xl">{unit.title}</h2>
                      <p className="mt-0.5 text-xs font-bold opacity-95 md:text-sm">{unit.subtitle}</p>
                      <div className="mt-3 h-2 w-full max-w-[240px] overflow-hidden rounded-full bg-black/15">
                        <div
                          className="h-full rounded-full bg-white transition-all duration-500"
                          style={{ width: `${Math.max(4, unitPct)}%` }}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = unit.lessons.find((l) => !progress.completedLessons[l.id]) || unit.lessons[0];
                        onStartLesson(next);
                      }}
                      className="shrink-0 rounded-2xl border-2 border-white/40 bg-white/20 px-4 py-2.5 text-xs font-black text-white backdrop-blur transition hover:bg-white/30 active:translate-y-0.5"
                    >
                      开始本单元
                    </button>
                  </div>
                </div>

                {/* Winding SVG Trail + 3D Spherical Nodes */}
                <div className="relative mx-auto flex w-full max-w-[300px] flex-col items-center">
                  <svg
                    className="pointer-events-none absolute left-0 top-0 h-full w-full"
                    viewBox={`0 0 300 ${svgH}`}
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d={pathD}
                      stroke="#DCE3EC"
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray="6 14"
                    />
                  </svg>

                  <div className="relative flex w-full flex-col items-center">
                    {unit.lessons.map((lesson) => {
                      const done = progress.completedLessons[lesson.id];
                      const isCurrent = lesson.id === firstUncompletedId;
                      const Icon = getLessonIcon(lesson.type);
                      const nodeColor = done ? '#FFC800' : isCurrent ? unit.color : '#FFFFFF';
                      const nodeShadow = done ? '#D99E00' : isCurrent ? unit.shadowColor : '#D1D9E2';
                      const iconColor = done ? '#5C3D00' : isCurrent ? '#FFFFFF' : '#7A8699';

                      return (
                        <div
                          key={lesson.id}
                          className="relative flex h-[128px] flex-col items-center justify-center"
                          style={{ transform: `translateX(${lesson.nodeOffset}px)` }}
                        >
                          {isCurrent && (
                            <div className="absolute -top-5 z-20 animate-bounce">
                              <div className="relative rounded-xl border-2 border-[#DCE3EC] bg-white px-3 py-1 text-[11px] font-black tracking-wide text-[#58CC02] shadow-md">
                                开始练习
                                <span className="absolute -bottom-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-[#DCE3EC] bg-white" />
                              </div>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => onStartLesson(lesson)}
                            aria-label={`${lesson.title} (${lesson.subtitle})`}
                            className={`duo-node flex h-[76px] w-[76px] items-center justify-center rounded-full border-2 ${
                              isCurrent
                                ? 'animate-pulse-ring border-white/30'
                                : done
                                  ? 'border-[#F2B705]'
                                  : 'border-[#DCE3EC]'
                            }`}
                            style={{
                              backgroundColor: nodeColor,
                              boxShadow: `0 7px 0 ${nodeShadow}, 0 12px 22px -10px ${nodeShadow}90`,
                              color: iconColor,
                              ['--node-shadow' as string]: nodeShadow,
                            }}
                          >
                            {done ? (
                              <Check className="h-9 w-9 stroke-[3.5]" />
                            ) : (
                              <Icon className="h-8 w-8 stroke-[2.5]" />
                            )}
                            {done && (
                              <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#58CC02] text-[10px] font-black text-white shadow-sm">
                                ★
                              </span>
                            )}
                          </button>

                          <div className="relative z-10 mt-2 rounded-xl bg-white/90 px-2.5 py-0.5 text-center shadow-[0_1px_2px_rgba(15,23,42,0.05)] backdrop-blur-sm">
                            <div className="text-[13px] font-black text-[#1E293B]">{lesson.title}</div>
                            <div className="text-[11px] font-bold text-[#64748B]">
                              {lesson.subtitle} · +{lesson.xpReward} XP
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        {/* Desktop Right Sidebar Stats & Quick Launch */}
        <aside className="hidden lg:block">
          <div className="sticky top-6 space-y-4">
            {/* Daily Goal Card with SVG Ring */}
            <div className="duo-card p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-[#1E293B]">今日学习进度</h3>
                <span className="rounded-full bg-[#E7FAD6] px-2 py-0.5 text-xs font-black text-[#3B8800]">
                  {dailyPct}%
                </span>
              </div>
              <div className="mt-4 flex items-center gap-3.5">
                <DailyGoalRing pct={dailyPct} />
                <div className="flex-1">
                  <div className="text-lg font-black text-[#1E293B]">
                    {progress.todayXp} <span className="text-xs font-bold text-[#94A3B8]">/ {progress.dailyGoalXp} XP</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E8EDF2]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#58CC02] to-[#89E219] transition-all duration-500"
                      style={{ width: `${dailyPct}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5 border-t-2 border-[#F1F5F9] pt-4 text-center">
                <div className="rounded-2xl bg-[#FFF6E5] p-3">
                  <div className="flex items-center justify-center gap-1 text-xl font-black text-[#FF9600]">
                    <Flame className="h-5 w-5 fill-[#FF9600]" /> {progress.streak}
                  </div>
                  <div className="text-[11px] font-bold text-[#B45309]">连续打卡</div>
                </div>
                <div className="rounded-2xl bg-[#EEFCE1] p-3">
                  <div className="text-xl font-black text-[#46A302]">{progress.xp}</div>
                  <div className="text-[11px] font-bold text-[#3B8800]">累计经验</div>
                </div>
              </div>
            </div>

            {/* Unlimited Mode Card (replaces Duolingo heart limits!) */}
            <div className="duo-card border-[#CDEFB4] bg-gradient-to-br from-[#F2FDE9] to-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-base font-black text-[#1E293B]">
                  <InfinityIcon className="h-5 w-5 stroke-[2.8] text-[#46A302]" /> 无限畅练模式
                </h3>
                <span className="rounded-full bg-[#58CC02] px-2.5 py-0.5 text-[10px] font-black text-white">
                  无限制
                </span>
              </div>
              <p className="mt-2 text-xs font-bold leading-relaxed text-[#4D6B3C]">
                已取消体力与关卡锁定：所有 6 大单元 / 42 关可任意顺序无限刷题，答错自动收进错题本，安心练习！
              </p>
            </div>

            {/* 2x2 Quick Specialty Drills */}
            <div className="duo-card p-5">
              <h3 className="flex items-center gap-1.5 text-base font-black text-[#1E293B]">
                <Sparkles className="h-4 w-4 text-[#58CC02]" /> 专项速刷
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {[
                  { label: '听写工坊', sub: '178句+667词', icon: Keyboard, bg: '#FFE8E8', fg: '#DC2626', fn: () => onOpenTab('dictation') },
                  { label: '听力 179', sub: '同义替换', icon: Headphones, bg: '#DDF4FF', fg: '#117EB5', fn: () => onQuickDrill('listening179') },
                  { label: '阅读 538', sub: '核心考点', icon: FileSearch, bg: '#F4E8FF', fg: '#6E32B8', fn: () => onQuickDrill('reading538') },
                  { label: '写作 100', sub: '高分译句', icon: PenTool, bg: '#FFF4E0', fg: '#B45309', fn: () => onQuickDrill('writing100') },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.fn}
                      className="flex flex-col items-start gap-1.5 rounded-2xl border-2 border-[#EDF1F5] bg-[#FAFBFD] p-3 text-left transition hover:-translate-y-0.5 hover:border-[#CBD5E1] hover:bg-white"
                    >
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-xl"
                        style={{ backgroundColor: item.bg, color: item.fg }}
                      >
                        <Icon className="h-4 w-4 stroke-[2.5]" />
                      </span>
                      <div className="text-xs font-black text-[#1E293B]">{item.label}</div>
                      <div className="text-[10px] font-bold text-[#94A3B8]">{item.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Drills */}
            <div className="duo-card p-5">
              <h3 className="text-base font-black text-[#1E293B]">随时加练</h3>
              <div className="mt-3 space-y-2.5">
                <button
                  type="button"
                  onClick={() => onQuickDrill('vocab')}
                  className="duo-btn duo-btn-green w-full justify-start px-4 py-3 text-sm"
                >
                  <BookOpen className="h-4 w-4" /> 随机 8 词快测
                </button>
                <button
                  type="button"
                  onClick={() => onQuickDrill('sentence')}
                  className="duo-btn duo-btn-blue w-full justify-start px-4 py-3 text-sm"
                >
                  <MessageSquareText className="h-4 w-4" /> 学术句型拼装
                </button>
                <button
                  type="button"
                  onClick={() => onQuickDrill('paraphrase')}
                  className="duo-btn duo-btn-purple w-full justify-start px-4 py-3 text-sm"
                >
                  <Repeat2 className="h-4 w-4" /> 同义替换消消乐
                </button>
                {progress.mistakes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onQuickDrill('mistakes')}
                    className="duo-btn duo-btn-red w-full justify-start px-4 py-3 text-sm"
                  >
                    <RotateCcw className="h-4 w-4" /> 消灭错题 ({progress.mistakes.length})
                  </button>
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
