import { CheckCircle2, Cloud, Download, Flame, Infinity as InfinityIcon, Play, RefreshCw, RotateCcw, Settings2, ShieldCheck, Trash2, Upload, UserCheck, Volume2, VolumeX, Zap } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { SkillKey, UserProgress } from '../types';
import { APP_VERSION, getTodayKey } from '../utils/storage';
import { CloudUser, SyncState } from '../utils/cloudSync';
import { OwlMascot } from './OwlMascot';

interface ReviewViewProps {
  progress: UserProgress;
  storagePersisted?: boolean;
  cloudUser?: CloudUser | null;
  syncState?: SyncState;
  lastSyncedAt?: number;
  onOpenAuth?: () => void;
  onManualSync?: () => void;
  onOpenAdmin?: () => void;
  onStartMistakes: () => void;
  onPracticeArchived?: () => void;
  onRemoveMistake: (id: string) => void;
  onUpdateSettings: (patch: Partial<UserProgress['settings']>) => void;
  onUpdateDailyGoal: (xp: number) => void;
  onOpenBanks?: () => void;
  onOpenResources?: () => void;
  onImportProgress: (data: UserProgress) => void;
  onResetAll: () => void;
}

export function ReviewView({
  progress,
  storagePersisted,
  cloudUser,
  syncState,
  lastSyncedAt,
  onOpenAuth,
  onManualSync,
  onOpenAdmin,
  onStartMistakes,
  onPracticeArchived,
  onRemoveMistake,
  onUpdateSettings,
  onUpdateDailyGoal,
  onOpenBanks,
  onOpenResources,
  onImportProgress,
  onResetAll,
}: ReviewViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [mistakeTab, setMistakeTab] = useState<'active' | 'resolved'>('active');
  const resolvedList = progress.resolvedMistakes || [];
  const masteredWords = Object.values(progress.wordProgress).filter((w) => w.mastery >= 2).length;
  const starredWords = Object.values(progress.wordProgress).filter((w) => w.starred).length;

  const insights = useMemo(() => {
    const history = progress.history || {};
    const days28: { key: string; label: string; xp: number; correct: number; total: number }[] = [];
    const base = new Date();
    for (let i = 27; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      const h = history[key];
      days28.push({
        key,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        xp: h?.xp || (key === progress.todayDate ? progress.todayXp : 0),
        correct: h?.correct || 0,
        total: h?.total || 0,
      });
    }
    const last7 = days28.slice(-7);
    const maxXp = Math.max(progress.dailyGoalXp || 50, ...last7.map((d) => d.xp), 20);
    const skills: { key: SkillKey; label: string; color: string }[] = [
      { key: 'vocab', label: '词汇拼写', color: '#58CC02' },
      { key: 'listening', label: '听力理解', color: '#1CB0F6' },
      { key: 'reading', label: '阅读定位', color: '#A560E8' },
      { key: 'sentence', label: '学术句型', color: '#FF9600' },
    ];
    return { days28, last7, maxXp, skills };
  }, [progress.history, progress.todayDate, progress.todayXp, progress.dailyGoalXp]);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ieltslingo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as UserProgress;
        if (typeof parsed.xp === 'number' && parsed.settings) {
          onImportProgress(parsed);
          window.alert('学习进度已成功恢复！');
        } else {
          window.alert('文件格式不正确，请选择导出的备份 JSON 文件。');
        }
      } catch {
        window.alert('读取备份文件失败，请重试。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 pb-24 pt-4 md:pb-12 md:pt-6">
      {/* Clean Hairline Summary Strip (replaces 4 boxed cards) */}
      <section className="rounded-3xl border border-[#E2E8F0] bg-white px-5 py-5">
        <div className="grid grid-cols-2 gap-y-4 sm:grid-cols-4 sm:divide-x sm:divide-[#EEF2F6]">
          <div className="sm:pr-4">
            <div className="text-xs font-semibold text-[#64748B]">连续打卡</div>
            <div className="mt-1 flex items-center gap-1 text-2xl font-black tabular-nums text-[#EA580C]">
              <Flame className="h-5 w-5 fill-[#FF9600] text-[#FF9600]" /> {progress.streak}
              <span className="text-xs font-bold text-[#94A3B8]">天</span>
            </div>
          </div>
          <div className="sm:px-4">
            <div className="text-xs font-semibold text-[#64748B]">累计经验</div>
            <div className="mt-1 flex items-center gap-1 text-2xl font-black tabular-nums text-[#46A302]">
              <Zap className="h-5 w-5 fill-[#FFC800] text-[#FF9600]" /> {progress.xp}
            </div>
          </div>
          <div className="sm:px-4">
            <div className="text-xs font-semibold text-[#64748B]">已掌握词汇</div>
            <div className="mt-1 text-2xl font-black tabular-nums text-[#0284C7]">{masteredWords}</div>
          </div>
          <div className="sm:pl-4">
            <div className="text-xs font-semibold text-[#64748B]">收藏生词</div>
            <div className="mt-1 text-2xl font-black tabular-nums text-[#7E22CE]">{starredWords}</div>
          </div>
        </div>

        {/* Learning Insights: 28-day heatmap + 7-day XP bars + Skill accuracy */}
        <div className="mt-5 grid grid-cols-1 gap-6 border-t border-[#EEF2F6] pt-5 md:grid-cols-[1.1fr_1fr]">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs font-black text-[#1E293B]">近 7 日经验趋势</span>
              <span className="text-[11px] font-bold text-[#94A3B8]">目标 {progress.dailyGoalXp} XP/天</span>
            </div>
            <div className="flex h-28 items-end gap-2 pt-2">
              {insights.last7.map((d) => {
                const hPct = d.xp > 0 ? Math.max(10, Math.round((d.xp / insights.maxXp) * 100)) : 4;
                const hitGoal = d.xp >= progress.dailyGoalXp;
                const isToday = d.key === getTodayKey();
                return (
                  <div key={d.key} className="flex flex-1 flex-col items-center gap-1.5" title={`${d.key} · ${d.xp} XP`}>
                    <span className="text-[10px] font-bold tabular-nums text-[#94A3B8]">
                      {d.xp > 0 ? d.xp : ''}
                    </span>
                    <div className="flex h-16 w-full items-end justify-center">
                      <div
                        className={`w-full max-w-[26px] rounded-t-lg transition-all duration-500 ${
                          d.xp === 0
                            ? 'bg-[#EEF2F6]'
                            : hitGoal
                              ? 'bg-[#58CC02]'
                              : 'bg-[#86EFAC]'
                        }`}
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span className={`text-[10px] font-bold tabular-nums ${isToday ? 'text-[#0F172A]' : 'text-[#94A3B8]'}`}>
                      {isToday ? '今' : d.label}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-bold text-[#64748B]">近 28 天打卡热力</div>
              <div className="grid grid-cols-14 gap-1">
                {insights.days28.map((d) => {
                  const bg =
                    d.xp >= progress.dailyGoalXp
                      ? '#46A302'
                      : d.xp >= Math.round(progress.dailyGoalXp * 0.5)
                        ? '#77DD18'
                        : d.xp > 0
                          ? '#C7F2A4'
                          : '#F1F5F9';
                  return (
                    <div
                      key={d.key}
                      title={`${d.key} · ${d.xp} XP${d.total > 0 ? ` · 正确率 ${Math.round((d.correct / d.total) * 100)}%` : ''}`}
                      className="aspect-square rounded-[4px] transition hover:scale-110"
                      style={{ backgroundColor: bg }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-center space-y-3 border-t border-[#EEF2F6] pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
            <div className="text-xs font-black text-[#1E293B]">听说读写分项正确率</div>
            {insights.skills.map((sk) => {
              const stat = progress.skillStats?.[sk.key];
              const total = stat?.total || 0;
              const pct = total > 0 ? Math.round(((stat?.correct || 0) / total) * 100) : 0;
              return (
                <div key={sk.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#334155]">{sk.label}</span>
                    <span className="tabular-nums text-[#64748B]">
                      {total > 0 ? `${pct}% (${stat?.correct}/${total})` : '待积累'}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${total > 0 ? Math.max(4, pct) : 0}%`, backgroundColor: sk.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Cloud Account & Auto-Sync Card */}
      <section className="duo-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                cloudUser ? 'bg-[#E7FAD6] text-[#3B8800]' : 'bg-[#DDF4FF] text-[#117EB5]'
              }`}
            >
              {cloudUser ? <UserCheck className="h-6 w-6" /> : <Cloud className="h-6 w-6" />}
            </div>
            <div>
              <h2 className="text-base font-black text-[#2B2B2B]">
                {cloudUser
                  ? `云端已登录：${cloudUser.displayName} (@${cloudUser.username})`
                  : syncState === 'unavailable'
                    ? '当前为纯本地模式'
                    : '云端账号与多端同步'}
              </h2>
              <p className="mt-0.5 text-xs font-bold text-[#777777]">
                {cloudUser
                  ? syncState === 'syncing'
                    ? '正在将最新练习进度同步至阿里云…'
                    : syncState === 'error'
                      ? '云端同步暂时失败，本机已安全保存'
                      : lastSyncedAt
                        ? `最近同步：${new Date(lastSyncedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · 每次练习自动默认保存`
                        : '每次练习与错题都会自动同步至云端'
                  : syncState === 'unavailable'
                    ? '进度已保存在本机浏览器与 IndexedDB；访问阿里云地址即可登录跨设备同步'
                    : '登录或注册账号后，手机和电脑自动共享单词、进度、错题和设置'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {cloudUser?.isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="duo-btn duo-btn-outline px-3.5 py-2 text-xs text-[#334155]"
              >
                后台
              </button>
            )}
            {cloudUser && onManualSync && (
              <button
                type="button"
                disabled={syncState === 'syncing'}
                onClick={onManualSync}
                className="duo-btn duo-btn-outline flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                同步
              </button>
            )}
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className={`duo-btn px-4 py-2 text-xs ${cloudUser ? 'duo-btn-blue' : 'duo-btn-green'}`}
              >
                {cloudUser ? '账号管理' : syncState === 'unavailable' ? '同步说明' : '登录 / 注册'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Mistakes Queue + Permanent Resolved Archive */}
      <section className="duo-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-[#2B2B2B]">
              错题本（永久留存档案）
            </h2>
            <p className="text-xs font-bold text-[#777777]">
              答错会自动记入「待攻克」并累计错误次数；重练答对后不会消失，而是永久归档到「已攻克记录」。
            </p>
          </div>
          {mistakeTab === 'active' && progress.mistakes.length > 0 && (
            <button
              type="button"
              onClick={onStartMistakes}
              className="duo-btn duo-btn-red px-5 py-2.5 text-sm"
            >
              <Play className="h-4 w-4 fill-white" /> 一键重练错题 ({progress.mistakes.length})
            </button>
          )}
          {mistakeTab === 'resolved' && resolvedList.length > 0 && onPracticeArchived && (
            <button
              type="button"
              onClick={onPracticeArchived}
              className="duo-btn duo-btn-green px-5 py-2.5 text-sm"
            >
              <RotateCcw className="h-4 w-4" /> 回炉巩固 ({resolvedList.length})
            </button>
          )}
        </div>

        {/* Active vs Resolved Tabs */}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setMistakeTab('active')}
            className={`rounded-xl border-2 px-3.5 py-1.5 text-xs font-extrabold transition ${
              mistakeTab === 'active'
                ? 'border-[#FF4B4B] bg-[#FFE8E8] text-[#C81E1E]'
                : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC]'
            }`}
          >
            待攻克 ({progress.mistakes.length})
          </button>
          <button
            type="button"
            onClick={() => setMistakeTab('resolved')}
            className={`rounded-xl border-2 px-3.5 py-1.5 text-xs font-extrabold transition ${
              mistakeTab === 'resolved'
                ? 'border-[#58CC02] bg-[#E7FAD6] text-[#2D6A00]'
                : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC]'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> 已攻克记录 ({resolvedList.length})
            </span>
          </button>
        </div>

        {mistakeTab === 'active' ? (
          progress.mistakes.length === 0 ? (
            <div className="mt-4 flex flex-col items-center rounded-2xl bg-[#F7F9FA] py-8 text-center">
              <OwlMascot mood="happy" size={76} />
              <p className="mt-3 text-sm font-black text-[#3B8800]">太棒了！待攻克错题已清空</p>
              <p className="mt-0.5 text-xs font-bold text-[#888888]">
                {resolvedList.length > 0
                  ? `你有 ${resolvedList.length} 道历史错题已永久保存在「已攻克记录」里。`
                  : '继续去闯关或刷词库挑战自己吧！'}
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {progress.mistakes.slice(0, 40).map((m) => (
                <div
                  key={m.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border-2 border-[#FFE0E0] bg-[#FFF8F8] p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-[#FFE0E0] px-2 py-0.5 text-[10px] font-black text-[#C81E1E]">
                        {m.item.badge}
                      </span>
                      <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-black text-[#B91C1C]">
                        曾错 {m.wrongCount ?? 1} 次
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-extrabold text-[#2B2B2B]">{m.prompt}</div>
                    <div className="mt-0.5 text-xs font-bold text-[#3B8800]">正确答案：{m.answer}</div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] font-semibold text-[#777777]">
                      {m.explanation}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveMistake(m.id)}
                    aria-label="删除错题记录"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#AFAFAF] hover:bg-white hover:text-[#FF4B4B]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )
        ) : resolvedList.length === 0 ? (
          <div className="mt-4 rounded-2xl bg-[#F7F9FA] py-8 text-center text-xs font-bold text-[#888888]">
            重练并答对的错题会自动永久归档在这里，方便你考前回顾曾经踩过的坑！
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {resolvedList.slice(0, 60).map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between gap-3 rounded-2xl border-2 border-[#D7F5C2] bg-[#F7FDF2] p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-[#E7FAD6] px-2 py-0.5 text-[10px] font-black text-[#2D6A00]">
                      已攻克
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-black text-[#64748B]">
                      {m.item.badge}
                    </span>
                    <span className="text-[10px] font-bold text-[#94A3B8]">
                      曾错 {m.wrongCount ?? 1} 次
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-[#1E293B]">{m.prompt}</div>
                  <div className="mt-0.5 text-xs font-bold text-[#3B8800]">正确答案：{m.answer}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveMistake(m.id)}
                  aria-label="删除历史记录"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#AFAFAF] hover:bg-white hover:text-[#FF4B4B]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Preferences */}
      <section className="duo-card space-y-4 p-5">
        <h2 className="flex items-center gap-2 text-lg font-black text-[#2B2B2B]">
          <Settings2 className="h-5 w-5 text-[#1CB0F6]" /> 学习偏好设置
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-[#F7F9FA] p-4">
            <div className="text-xs font-extrabold text-[#666666]">默认口音</div>
            <div className="mt-2 flex gap-2">
              {(['en-GB', 'en-US'] as const).map((acc) => (
                <button
                  key={acc}
                  type="button"
                  onClick={() => onUpdateSettings({ accent: acc })}
                  className={`duo-btn flex-1 py-2 text-xs ${
                    progress.settings.accent === acc ? 'duo-btn-blue' : 'duo-btn-outline'
                  }`}
                >
                  {acc === 'en-GB' ? 'UK 英式发音' : 'US 美式发音'}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-[#F7F9FA] p-4">
            <div className="text-xs font-extrabold text-[#666666]">每日目标 XP</div>
            <div className="mt-2 flex gap-2">
              {[30, 50, 100].map((goal) => (
                <button
                  key={goal}
                  type="button"
                  onClick={() => onUpdateDailyGoal(goal)}
                  className={`duo-btn flex-1 py-2 text-xs ${
                    progress.dailyGoalXp === goal ? 'duo-btn-green' : 'duo-btn-outline'
                  }`}
                >
                  {goal} XP
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-[#F7F9FA] p-4">
            <div>
              <div className="text-sm font-extrabold text-[#2B2B2B]">即时反馈音效</div>
              <div className="text-xs font-bold text-[#888888]">答对/答错提示音</div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ soundEnabled: !progress.settings.soundEnabled })}
              className={`duo-btn px-4 py-2 text-xs ${
                progress.settings.soundEnabled ? 'duo-btn-green' : 'duo-btn-outline'
              }`}
            >
              {progress.settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {progress.settings.soundEnabled ? '已开启' : '已静音'}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-[#F7F9FA] p-4">
            <div>
              <div className="text-sm font-extrabold text-[#2B2B2B]">切题自动朗读</div>
              <div className="text-xs font-bold text-[#888888]">单词题自动播音</div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ autoPlayAudio: !progress.settings.autoPlayAudio })}
              className={`duo-btn px-4 py-2 text-xs ${
                progress.settings.autoPlayAudio ? 'duo-btn-blue' : 'duo-btn-outline'
              }`}
            >
              {progress.settings.autoPlayAudio ? '已开启' : '已关闭'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#F0F0F0] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#E7FAD6] px-3 py-2 text-xs font-black text-[#3B8800]">
              <InfinityIcon className="h-4 w-4 stroke-[2.8]" /> 无限畅练已开启（无体力限制）
            </span>
            <button
              type="button"
              onClick={handleExport}
              className="duo-btn duo-btn-outline px-4 py-2.5 text-xs"
            >
              <Download className="h-4 w-4 text-[#1899D6]" /> 导出进度备份
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="duo-btn duo-btn-outline px-4 py-2.5 text-xs"
            >
              <Upload className="h-4 w-4 text-[#58CC02]" /> 导入备份
            </button>
            <input ref={fileRef} type="file" accept="application/json" onChange={handleImport} className="hidden" />
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('确定要清空所有本地学习记录吗？此操作不可撤销。')) {
                onResetAll();
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#999999] hover:text-[#FF4B4B]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> 重置全部进度
          </button>
        </div>
        <div className="rounded-2xl border-2 border-[#CDEFB4] bg-[#F2FDE9] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#2D6A00]">
              <ShieldCheck className="h-4 w-4 text-[#46A302]" />
              版本升级自动记忆保护已开启（v{APP_VERSION}）
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black text-[#3B8800]">
              {storagePersisted ? '系统级持久存储' : '双层备份 LocalStorage + IndexedDB'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] font-bold leading-relaxed text-[#4D6B3C]">
            你的 XP、连续打卡、收藏单词、错题本、已选词库题材与拼写进度均采用双层本地存储并自动兼容后续版本升级——更新网站（保持同一域名）时原先数据会自动完整留存！跨设备同步可用上方「导出/导入备份」。
          </p>
        </div>
        {onOpenBanks && (
          <button
            type="button"
            onClick={onOpenBanks}
            className="duo-btn duo-btn-outline w-full py-2.5 text-xs md:hidden"
          >
            打开开源公开题库（226 道全真风阅读/听力题）→
          </button>
        )}
        {onOpenResources && (
          <button
            type="button"
            onClick={onOpenResources}
            className="duo-btn duo-btn-outline w-full py-2.5 text-xs md:hidden"
          >
            打开免费官方雅思资源库（British Council / IELTS.org 等）→
          </button>
        )}
      </section>
    </div>
  );
}
