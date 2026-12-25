import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  KeyRound,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import {
  adminDeleteUser,
  AdminOverview,
  adminResetPassword,
  adminRevokeSessions,
  adminToggleAdmin,
  adminToggleDisabled,
  AdminUserRow,
  CloudUser,
  fetchAdminOverview,
  fetchAdminUsers,
} from '../utils/cloudSync';

interface AdminViewProps {
  currentUser: CloudUser | null;
  onOpenAuth: () => void;
  onBack?: () => void;
}

function formatRelative(ts: number, serverTime: number): string {
  if (!ts) return '从未登录';
  const diffSec = Math.max(0, Math.floor((serverTime - ts) / 1000));
  if (diffSec < 60) return `${diffSec} 秒前`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  return `${Math.floor(diffSec / 86400)} 天前`;
}

function formatDate(ts: number): string {
  if (!ts) return '—';
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}-${day} ${hh}:${mm}`;
}

export function AdminView({ currentUser, onOpenAuth, onBack }: AdminViewProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [serverTime, setServerTime] = useState(Date.now());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'online' | 'disabled'>('all');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [busyId, setBusyId] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3000);
  };

  const loadAll = useCallback(
    async (silent = false) => {
      if (!currentUser?.isAdmin) return;
      if (!silent) setLoading(true);
      setError('');
      try {
        const [ov, us] = await Promise.all([fetchAdminOverview(), fetchAdminUsers(query)]);
        setOverview(ov);
        setUsers(us.list);
        setServerTime(us.serverTime || ov.serverTime || Date.now());
      } catch (err) {
        setError(err instanceof Error ? err.message : '加载管理数据失败');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [currentUser?.isAdmin, query],
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useEffect(() => {
    if (!autoRefresh || !currentUser?.isAdmin) return;
    const t = window.setInterval(() => {
      void loadAll(true);
    }, 15_000);
    return () => window.clearInterval(t);
  }, [autoRefresh, currentUser?.isAdmin, loadAll]);

  if (!currentUser?.isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-5 py-16 text-center">
        <Shield className="mx-auto mb-3 h-9 w-9 text-[#94A3B8]" />
        <h2 className="text-lg font-extrabold text-[#0F172A]">仅限管理员访问</h2>
        <p className="mt-1.5 text-sm text-[#64748B]">请使用管理员账号登录后查看用户与在线数据。</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-bold text-[#334155] hover:bg-[#F8FAFC]"
            >
              返回练习
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAuth}
            className="rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-bold text-white hover:bg-[#1E293B]"
          >
            登录账号
          </button>
        </div>
      </div>
    );
  }

  const filtered = users.filter((u) => {
    if (filter === 'online') return u.isOnline;
    if (filter === 'disabled') return u.disabled;
    return true;
  });

  const stats = overview?.stats;

  const handleAction = async (userId: string, fn: () => Promise<void>, okMsg: string) => {
    setBusyId(userId);
    setError('');
    try {
      await fn();
      showToast(okMsg);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setBusyId('');
    }
  };

  const kpis = [
    { label: '当前在线', value: stats?.onlineUsers ?? '—', live: true },
    { label: '注册总人数', value: stats?.totalUsers ?? '—' },
    { label: '24h 活跃', value: stats?.activeUsers24h ?? '—' },
    { label: '24h 新注册', value: stats?.newUsers24h ?? '—' },
    { label: '登录设备数', value: stats?.activeSessions ?? '—' },
    { label: '累计总 XP', value: stats?.totalSyncedXp ?? '—' },
  ];

  return (
    <div className="min-h-dvh bg-white md:min-h-screen">
      <div className="mx-auto max-w-5xl px-5 pb-24 pt-6 md:px-8 md:pb-12 md:pt-8">
        {/* Clean Editorial Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-5">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-black tracking-tight text-[#0F172A]">管理后台</h1>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A34A]">
                <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
                {stats?.onlineUsers ?? 0} 人在线
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-[#64748B]">
              管理员 {currentUser.displayName} (@{currentUser.username}) · 2 分钟内有活动计为在线
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="rounded-lg px-3 py-1.5 text-xs font-bold text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                返回学习
              </button>
            )}
            <a
              href={`${import.meta.env.BASE_URL || '/'}api/admin/backup`}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-bold text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <Download className="h-3.5 w-3.5" />
              备份
            </a>
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                autoRefresh
                  ? 'border-[#BBF7D0] text-[#15803D] hover:bg-[#F0FDF4]'
                  : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC]'
              }`}
            >
              {autoRefresh ? '自动刷新 15s' : '已暂停自动刷新'}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadAll(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#1E293B] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
          </div>
        </header>

        {/* Inline feedback messages */}
        {toast && (
          <div className="mt-4 flex items-center gap-2 border-l-2 border-[#22C55E] py-1 pl-3 text-sm font-bold text-[#15803D]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toast}
          </div>
        )}
        {error && (
          <div className="mt-4 border-l-2 border-[#EF4444] py-1 pl-3 text-sm font-bold text-[#B91C1C]">
            {error}
          </div>
        )}

        {/* Clean Hairline KPI Strip — no boxed cards */}
        <section className="grid grid-cols-3 border-b border-[#E2E8F0] py-6 sm:grid-cols-6 sm:divide-x sm:divide-[#E2E8F0]">
          {kpis.map((item, idx) => (
            <div
              key={item.label}
              className={`py-2 sm:py-0 ${idx === 0 ? 'sm:pr-4' : 'sm:px-4'}`}
            >
              <div className="text-xs font-medium text-[#64748B]">{item.label}</div>
              <div className="mt-1 flex items-center gap-1.5 text-2xl font-black tabular-nums tracking-tight text-[#0F172A]">
                {item.live && <span className="h-2 w-2 rounded-full bg-[#22C55E]" />}
                {item.value}
              </div>
            </div>
          ))}
        </section>

        {/* Toolbar: Underline Filter Tabs + Minimal Search */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pt-5">
          <div className="flex items-center gap-6">
            {(
              [
                { id: 'all', label: `全部用户`, count: users.length },
                { id: 'online', label: `在线`, count: users.filter((u) => u.isOnline).length },
                { id: 'disabled', label: `已停用`, count: users.filter((u) => u.disabled).length },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`border-b-2 pb-3 text-sm font-bold transition ${
                    active
                      ? 'border-[#0F172A] text-[#0F172A]'
                      : 'border-transparent text-[#64748B] hover:text-[#334155]'
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 text-xs font-semibold tabular-nums text-[#94A3B8]">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative mb-2.5 w-full sm:w-60">
            <Search className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索用户名或昵称"
              className="w-full border-b border-transparent bg-transparent py-1 pl-6 pr-2 text-sm font-medium text-[#0F172A] placeholder-[#94A3B8] outline-none transition focus:border-[#0F172A]"
            />
          </div>
        </div>

        {/* Summary line */}
        <div className="flex items-center justify-between py-3 text-xs font-medium text-[#94A3B8]">
          <span>
            累计过关 {stats?.totalCompletedLessons ?? 0} 次 · 累计已学 {stats?.totalSyncedWords ?? 0} 词
          </span>
          <span>共 {filtered.length} 条记录</span>
        </div>

        {/* Clean Borderless Data Table (Desktop) & Hairline List (Mobile) */}
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-sm font-medium text-[#94A3B8]">
            暂无匹配的注册账号
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  <th className="py-2.5 pr-4">用户</th>
                  <th className="py-2.5 px-3">状态</th>
                  <th className="py-2.5 px-3">学习进度</th>
                  <th className="py-2.5 px-3">设备</th>
                  <th className="py-2.5 px-3">注册 / 同步</th>
                  <th className="py-2.5 pl-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filtered.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const isBusy = busyId === u.id;
                  return (
                    <tr key={u.id} className="transition hover:bg-[#F8FAFC]">
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#0F172A]">{u.displayName}</span>
                          {u.isAdmin && (
                            <span className="text-[11px] font-bold text-[#2563EB]">管理员</span>
                          )}
                          {isSelf && (
                            <span className="text-[11px] font-semibold text-[#94A3B8]">（我）</span>
                          )}
                        </div>
                        <div className="text-xs font-medium text-[#64748B]">@{u.username}</div>
                      </td>

                      <td className="py-3.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                            u.disabled
                              ? 'text-[#DC2626]'
                              : u.isOnline
                                ? 'text-[#16A34A]'
                                : 'text-[#64748B]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              u.disabled
                                ? 'bg-[#DC2626]'
                                : u.isOnline
                                  ? 'bg-[#22C55E]'
                                  : 'bg-[#CBD5E1]'
                            }`}
                          />
                          {u.disabled ? '已停用' : u.isOnline ? '在线' : formatRelative(u.lastSeenAt, serverTime)}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-xs font-medium tabular-nums text-[#334155]">
                        <div>
                          <strong className="font-bold text-[#0F172A]">{u.xp}</strong> XP
                          <span className="mx-1.5 text-[#CBD5E1]">·</span>
                          {u.streak} 天
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {u.completedLessons} 关 · {u.wordsPracticed} 词 · 错题 {u.mistakesCount}/{u.resolvedMistakesCount}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-xs font-bold tabular-nums text-[#475569]">
                        {u.activeSessions}
                      </td>

                      <td className="py-3.5 px-3 text-[11px] font-medium tabular-nums text-[#64748B]">
                        <div>注 {formatDate(u.createdAt)}</div>
                        <div className="text-[#94A3B8]">
                          {u.progressUpdatedAt ? `同 ${formatDate(u.progressUpdatedAt)}` : '未同步'}
                        </div>
                      </td>

                      <td className="py-3.5 pl-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setResetTarget(u);
                              setNewPassword('');
                            }}
                            title="重置密码"
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-[#475569] transition hover:bg-[#E2E8F0]/60 hover:text-[#0F172A]"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            改密
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || u.activeSessions === 0}
                            onClick={() =>
                              void handleAction(
                                u.id,
                                async () => {
                                  await adminRevokeSessions(u.id);
                                },
                                `已将 @${u.username} 强制下线`,
                              )
                            }
                            title="强制下线"
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-[#475569] transition hover:bg-[#E2E8F0]/60 hover:text-[#0F172A] disabled:opacity-30"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            下线
                          </button>
                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleAction(
                                    u.id,
                                    async () => {
                                      await adminToggleAdmin(u.id);
                                    },
                                    u.isAdmin ? `已取消 @${u.username} 管理员` : `已将 @${u.username} 设为管理员`,
                                  )
                                }
                                className="rounded-md px-2 py-1 text-xs font-bold text-[#2563EB] transition hover:bg-[#EFF6FF]"
                              >
                                {u.isAdmin ? '去管理' : '设管理'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleAction(
                                    u.id,
                                    async () => {
                                      await adminToggleDisabled(u.id);
                                    },
                                    u.disabled ? `已启用 @${u.username}` : `已停用 @${u.username}`,
                                  )
                                }
                                className="rounded-md px-2 py-1 text-xs font-bold text-[#D97706] transition hover:bg-[#FFFBEB]"
                              >
                                {u.disabled ? '启用' : '停用'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setDeleteTarget(u)}
                                title="删除账号"
                                className="rounded-md p-1 text-[#94A3B8] transition hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-base font-black text-[#0F172A]">重置 @{resetTarget.username} 的密码</h3>
              <button type="button" onClick={() => setResetTarget(null)} className="text-[#94A3B8] hover:text-[#0F172A]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-xs font-medium text-[#64748B]">重置后该账号现有登录设备会自动下线。</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await handleAction(
                  resetTarget.id,
                  async () => {
                    await adminResetPassword(resetTarget.id, newPassword);
                    setResetTarget(null);
                    setNewPassword('');
                  },
                  `已重置 @${resetTarget.username} 的密码`,
                );
              }}
              className="space-y-3"
            >
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="输入新密码（至少 6 位）"
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-[#0F172A]"
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-lg px-4 py-2 text-xs font-bold text-[#64748B] hover:bg-[#F1F5F9]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busyId === resetTarget.id}
                  className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E293B]"
                >
                  确认重置
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black text-[#0F172A]">删除账号 @{deleteTarget.username}？</h3>
            <p className="mt-2 text-xs font-medium text-[#64748B]">
              将永久清除该用户的账号、会话和云端学习记录，此操作不可恢复。
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg px-4 py-2 text-xs font-bold text-[#64748B] hover:bg-[#F1F5F9]"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={async () => {
                  await handleAction(
                    deleteTarget.id,
                    async () => {
                      await adminDeleteUser(deleteTarget.id);
                      setDeleteTarget(null);
                    },
                    `已删除账号 @${deleteTarget.username}`,
                  );
                }}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold text-white hover:bg-[#B91C1C]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
