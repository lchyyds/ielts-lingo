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
  dueCount: number;
  onStartLesson: (lesson: PathLesson) => void;
  onQuickDrill: (kind: 'vocab' | 'sentence' | 'paraphrase' | 'listening179' | 'reading538' | 'writing100' | 'mistakes' | 'due') => void;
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
  dueCount,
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
          {/* Flagship Hero Banner — lighter, cleaner typography */}
          <div className="relative overflow-hidden rounded-3xl border border-[#DCE7D4] bg-gradient-to-br from-[#F3FDE9] via-white to-[#EDF7FF] p-5 md:p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-[#4D7C0F]">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#58CC02] px-2.5 py-0.5 text-[11px] font-black text-white">
                    <Sparkles className="h-3 w-3" /> IELTSLingo
                  </span>
                  <span className="tabular-nums text-[#64748B]">
                    已完成 {totalCompleted} / {flatLessons.length} 关
                  </span>
                </div>
                <h1 className="mt-2.5 text-xl font-black tracking-tight text-[#0F172A] md:text-2xl">
                  每天 10 分钟，听说读写全真冲刺
                </h1>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-extrabold">
                  {[
                    { label: '5,540 词全库', color: '#3B8800', onClick: () => onOpenTab('vocab') },
                    { label: '听力 179 替换', color: '#0284C7', onClick: () => onQuickDrill('listening179') },
                    { label: '阅读 538 考点', color: '#7E22CE', onClick: () => onQuickDrill('reading538') },
                    { label: '写作 100 句', color: '#B45309', onClick: () => onQuickDrill('writing100') },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onClick}
                      className="underline decoration-current/25 underline-offset-4 transition hover:opacity-75"
                      style={{ color: item.color }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="hidden shrink-0 sm:block">
                <OwlMascot mood="study" size={76} className="animate-float" />
              </div>
            </div>

            {dueCount > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0]/80 pt-3.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#92400E] sm:text-sm">
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                  <span>
                    记忆曲线提醒：今天有 <strong className="font-black tabular-nums">{dueCount}</strong> 个单词到期该复习了
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickDrill('due')}
                  className="duo-btn duo-btn-amber px-4 py-1.5 text-xs"
                >
                  立即复习
                </button>
              </div>
            )}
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
            const stepH = 160;
            const svgH = Math.max(150, (unit.lessons.length - 1) * stepH + 100);
            const points = unit.lessons.map((l, idx) => ({
              x: 150 + l.nodeOffset,
              y: 52 + idx * stepH,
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
                      const level = done ? Math.min(5, Math.max(1, done.level ?? done.times ?? 1)) : 0;
                      const isMastered = level >= 5;
                      const isCurrent = lesson.id === firstUncompletedId;
                      const Icon = getLessonIcon(lesson.type);
                      const nodeColor = done ? (isMastered ? '#FFB800' : '#FFC800') : isCurrent ? unit.color : '#FFFFFF';
                      const nodeShadow = done ? '#C98A00' : isCurrent ? unit.shadowColor : '#D1D9E2';
                      const iconColor = done ? '#5C3D00' : isCurrent ? '#FFFFFF' : '#7A8699';
                      const arcRadius = 42;
                      const arcCirc = 2 * Math.PI * arcRadius;
                      const arcOffset = arcCirc - (level / 5) * arcCirc;

                      return (
                        <div
                          key={lesson.id}
                          className="relative flex h-[160px] flex-col items-center justify-center"
                          style={{ transform: `translateX(${lesson.nodeOffset}px)` }}
                        >
                          {isCurrent && (
                            <div className="absolute -top-2 z-20 animate-bounce">
                              <div className="relative rounded-xl border-2 border-[#DCE3EC] bg-white px-3 py-1 text-[11px] font-black tracking-wide text-[#58CC02] shadow-md">
                                开始练习
                                <span className="absolute -bottom-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-[#DCE3EC] bg-white" />
                              </div>
                            </div>
                          )}

                          <div className="relative flex h-[92px] w-[92px] items-center justify-center">
                            {done && (
                              <svg
                                className="pointer-events-none absolute inset-0 h-[92px] w-[92px] -rotate-90"
                                viewBox="0 0 92 92"
                                aria-hidden="true"
                              >
                                <circle cx="46" cy="46" r={arcRadius} fill="none" stroke="#E5E9F0" strokeWidth="5" />
                                <circle
                                  cx="46"
                                  cy="46"
                                  r={arcRadius}
                                  fill="none"
                                  stroke={isMastered ? '#F59E0B' : '#58CC02'}
                                  strokeWidth="5"
                                  strokeLinecap="round"
                                  strokeDasharray={arcCirc}
                                  strokeDashoffset={arcOffset}
                                />
                              </svg>
                            )}
                            <button
                              type="button"
                              onClick={() => onStartLesson(lesson)}
                              aria-label={`${lesson.title} (${lesson.subtitle})${done ? ` · Lv.${level}` : ''}`}
                              className={`duo-node flex h-[74px] w-[74px] items-center justify-center rounded-full border-2 ${
                                isCurrent
                                  ? 'animate-pulse-ring border-white/30'
                                  : done
                                    ? 'border-[#F2B705]'
                                    : 'border-[#DCE3EC]'
                              }`}
                              style={{
                                backgroundColor: nodeColor,
                                boxShadow: `0 6px 0 ${nodeShadow}, 0 12px 20px -10px ${nodeShadow}90`,
                                color: iconColor,
                                ['--node-shadow' as string]: nodeShadow,
                              }}
                            >
                              {done ? (
                                <Check className="h-8 w-8 stroke-[3.5]" />
                              ) : (
                                <Icon className="h-8 w-8 stroke-[2.5]" />
                              )}
                              {done && (
                                <span
                                  className={`absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-white px-1 text-[10px] font-black text-white shadow-sm ${
                                    isMastered ? 'bg-[#F59E0B]' : 'bg-[#58CC02]'
                                  }`}
                                >
                                  {isMastered ? '★' : `${level}`}
                                </span>
                              )}
                            </button>
                          </div>

                          <div className="relative z-10 mt-0.5 rounded-xl bg-white/90 px-2.5 py-0.5 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm">
                            <div className="text-[13px] font-black text-[#1E293B]">{lesson.title}</div>
                            <div className="text-[11px] font-bold text-[#64748B]">
                              {lesson.subtitle} · {done ? `Lv.${level}/5` : `+${lesson.xpReward} XP`}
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

        {/* Desktop Right Sidebar — calmer 2-panel layout with hairlines instead of box soup */}
        <aside className="hidden lg:block">
          <div className="sticky top-6 space-y-4">
            {/* Panel 1: Progress + Streak + Unlimited Note */}
            <div className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-[#0F172A]">今日目标</h3>
                <span className="text-xs font-black tabular-nums text-[#46A302]">{dailyPct}%</span>
              </div>
              <div className="mt-3.5 flex items-center gap-3.5">
                <DailyGoalRing pct={dailyPct} />
                <div className="flex-1">
                  <div className="text-lg font-black tabular-nums text-[#0F172A]">
                    {progress.todayXp}{' '}
                    <span className="text-xs font-bold text-[#94A3B8]">/ {progress.dailyGoalXp} XP</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EEF2F6]">
                    <div
                      className="h-full rounded-full bg-[#58CC02] transition-all duration-500"
                      style={{ width: `${dailyPct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 divide-x divide-[#EEF2F6] border-t border-[#EEF2F6] pt-4 text-center">
                <div>
                  <div className="flex items-center justify-center gap-1 text-xl font-black tabular-nums text-[#EA580C]">
                    <Flame className="h-4 w-4 fill-[#FF9600] text-[#FF9600]" /> {progress.streak}
                  </div>
                  <div className="text-[11px] font-bold text-[#64748B]">连续打卡</div>
                </div>
                <div>
                  <div className="text-xl font-black tabular-nums text-[#46A302]">{progress.xp}</div>
                  <div className="text-[11px] font-bold text-[#64748B]">累计 XP</div>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-[#EEF2F6] pt-3.5 text-xs font-bold text-[#4D7C0F]">
                <InfinityIcon className="h-4 w-4 shrink-0 stroke-[2.8] text-[#58CC02]" />
                <span>无限畅练 · 全 42 关自由刷题，不扣体力</span>
              </div>
            </div>

            {/* Panel 2: Quick Specialties & Drills */}
            <div className="rounded-3xl border border-[#E2E8F0] bg-white p-5">
              <h3 className="text-sm font-black text-[#0F172A]">专项速刷</h3>
              <div className="mt-2 divide-y divide-[#F1F5F9]">
                {[
                  { label: '听写工坊', sub: '178 句 · 667 词', icon: Keyboard, fg: '#DC2626', fn: () => onOpenTab('dictation') },
                  { label: '听力 179 同义替换', sub: '考点速配', icon: Headphones, fg: '#0284C7', fn: () => onQuickDrill('listening179') },
                  { label: '阅读 538 核心考点', sub: '高频必考', icon: FileSearch, fg: '#7E22CE', fn: () => onQuickDrill('reading538') },
                  { label: '写作 100 高分句型', sub: '译句拼装', icon: PenTool, fg: '#B45309', fn: () => onQuickDrill('writing100') },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.fn}
                      className="flex w-full items-center gap-3 py-2.5 text-left transition hover:opacity-75"
                    >
                      <Icon className="h-4 w-4 shrink-0 stroke-[2.5]" style={{ color: item.fg }} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-extrabold text-[#1E293B]">{item.label}</div>
                      </div>
                      <span className="text-[11px] font-bold text-[#94A3B8]">{item.sub}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 space-y-2 border-t border-[#EEF2F6] pt-4">
                {dueCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onQuickDrill('due')}
                    className="duo-btn duo-btn-amber w-full justify-start px-4 py-2.5 text-xs"
                  >
                    <RotateCcw className="h-4 w-4" /> 今日到期复习 ({dueCount} 词)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onQuickDrill('vocab')}
                  className="duo-btn duo-btn-green w-full justify-start px-4 py-2.5 text-xs"
                >
                  <BookOpen className="h-4 w-4" /> 随机 8 词快测
                </button>
                <button
                  type="button"
                  onClick={() => onQuickDrill('sentence')}
                  className="duo-btn duo-btn-blue w-full justify-start px-4 py-2.5 text-xs"
                >
                  <MessageSquareText className="h-4 w-4" /> 学术句型拼装
                </button>
                {progress.mistakes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onQuickDrill('mistakes')}
                    className="duo-btn duo-btn-red w-full justify-start px-4 py-2.5 text-xs"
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
