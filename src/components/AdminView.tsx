import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  CheckCircle2,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
  Zap,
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
}

function formatRelative(ts: number, serverTime: number): string {
  if (!ts) return '从未在线';
  const diffSec = Math.max(0, Math.floor((serverTime - ts) / 1000));
  if (diffSec < 60) return `${diffSec} 秒前`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  return `${Math.floor(diffSec / 86400)} 天前`;
}

function formatDate(ts: number): string {
  if (!ts) return '-';
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day} ${hh}:${mm}`;
}

export function AdminView({ currentUser, onOpenAuth }: AdminViewProps) {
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
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="duo-card p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#B45309]">
            <Shield className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-black text-[#1F2937]">需要管理员权限</h2>
          <p className="mt-2 text-sm font-bold text-[#64748B]">
            请使用管理员账号登录后查看注册人数、在线人数和账号管理面板。
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="duo-btn duo-btn-green mt-5 px-6 py-2.5 text-sm"
          >
            登录管理员账号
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

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-24 pt-4 md:pb-12 md:pt-6">
      {/* Header Banner */}
      <section className="duo-card flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] p-5 text-white">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
            <ShieldCheck className="h-7 w-7 text-[#4ADE80]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black tracking-tight">管理后台</h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#22C55E]/25 px-2.5 py-0.5 text-[11px] font-extrabold text-[#BBF7D0]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#4ADE80]" />
                实时在线统计
              </span>
            </div>
            <p className="mt-0.5 text-xs font-bold text-white/75">
              当前管理员：{currentUser.displayName} (@{currentUser.username}) · 2 分钟内有活动计为在线
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
              autoRefresh
                ? 'border-[#4ADE80]/50 bg-[#22C55E]/20 text-[#DCFCE7]'
                : 'border-white/25 bg-white/10 text-white/80'
            }`}
          >
            {autoRefresh ? '自动刷新: 开 (15s)' : '自动刷新: 关'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll(false)}
            className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-[#0F172A] transition hover:bg-[#E2E8F0]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </section>

      {toast && (
        <div className="flex items-center gap-2 rounded-2xl border-2 border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-sm font-extrabold text-[#166534]">
          <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border-2 border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-sm font-extrabold text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="duo-card p-4 text-center">
          <div className="flex items-center justify-center gap-1.5 text-2xl font-black text-[#16A34A]">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#22C55E]" />
            {stats?.onlineUsers ?? '-'}
          </div>
          <div className="mt-1 text-xs font-extrabold text-[#64748B]">当前在线</div>
        </div>
        <div className="duo-card p-4 text-center">
          <div className="flex items-center justify-center gap-1 text-2xl font-black text-[#1D4ED8]">
            <Users className="h-5 w-5" />
            {stats?.totalUsers ?? '-'}
          </div>
          <div className="mt-1 text-xs font-extrabold text-[#64748B]">注册总人数</div>
        </div>
        <div className="duo-card p-4 text-center">
          <div className="flex items-center justify-center gap-1 text-2xl font-black text-[#0284C7]">
            <Activity className="h-5 w-5" />
            {stats?.activeUsers24h ?? '-'}
          </div>
          <div className="mt-1 text-xs font-extrabold text-[#64748B]">24h 活跃</div>
        </div>
        <div className="duo-card p-4 text-center">
          <div className="flex items-center justify-center gap-1 text-2xl font-black text-[#7C3AED]">
            <UserPlus className="h-5 w-5" />
            {stats?.newUsers24h ?? '-'}
          </div>
          <div className="mt-1 text-xs font-extrabold text-[#64748B]">24h 新注册</div>
        </div>
        <div className="duo-card p-4 text-center">
          <div className="flex items-center justify-center gap-1 text-2xl font-black text-[#0D9488]">
            <MonitorSmartphone className="h-5 w-5" />
            {stats?.activeSessions ?? '-'}
          </div>
          <div className="mt-1 text-xs font-extrabold text-[#64748B]">有效登录设备</div>
        </div>
        <div className="duo-card p-4 text-center">
          <div className="flex items-center justify-center gap-1 text-2xl font-black text-[#D97706]">
            <Zap className="h-5 w-5 fill-[#FBBF24] text-[#D97706]" />
            {stats?.totalSyncedXp ?? '-'}
          </div>
          <div className="mt-1 text-xs font-extrabold text-[#64748B]">累计总 XP</div>
        </div>
      </section>

      {/* Users Management List */}
      <section className="duo-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-[#1F2937]">注册账号列表 ({filtered.length})</h2>
            <p className="text-xs font-bold text-[#64748B]">
              累计已完成 {stats?.totalCompletedLessons ?? 0} 关 · 累计已练习 {stats?.totalSyncedWords ?? 0} 个单词
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜用户名或昵称…"
                className="w-44 rounded-xl border-2 border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-9 pr-3 text-xs font-bold outline-none focus:border-[#1CB0F6] focus:bg-white sm:w-52"
              />
            </div>
            <div className="flex rounded-xl bg-[#F1F5F9] p-1 text-xs font-extrabold">
              {(
                [
                  { id: 'all', label: '全部' },
                  { id: 'online', label: '在线' },
                  { id: 'disabled', label: '已停用' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    filter === tab.id ? 'bg-white text-[#117EB5] shadow-sm' : 'text-[#64748B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-[#F8FAFC] py-10 text-center text-sm font-bold text-[#94A3B8]">
            没有匹配的账号记录
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((u) => {
              const isSelf = u.id === currentUser.id;
              const isBusy = busyId === u.id;
              return (
                <div
                  key={u.id}
                  className={`rounded-2xl border-2 p-4 transition ${
                    u.disabled
                      ? 'border-[#FECACA] bg-[#FEF2F2]/60'
                      : u.isOnline
                        ? 'border-[#BBF7D0] bg-[#F0FDF4]/60'
                        : 'border-[#E5E9F0] bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-black ${
                            u.disabled
                              ? 'bg-[#FEE2E2] text-[#B91C1C]'
                              : u.isOnline
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : 'bg-[#F1F5F9] text-[#64748B]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              u.disabled
                                ? 'bg-[#DC2626]'
                                : u.isOnline
                                  ? 'animate-pulse bg-[#22C55E]'
                                  : 'bg-[#94A3B8]'
                            }`}
                          />
                          {u.disabled ? '已停用' : u.isOnline ? '在线' : formatRelative(u.lastSeenAt, serverTime)}
                        </span>
                        <span className="text-base font-black text-[#1F2937]">{u.displayName}</span>
                        <span className="text-xs font-bold text-[#64748B]">@{u.username}</span>
                        {u.isAdmin && (
                          <span className="rounded-full bg-[#DBEAFE] px-2 py-0.5 text-[10px] font-black text-[#1D4ED8]">
                            管理员
                          </span>
                        )}
                        {isSelf && (
                          <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-black text-[#B45309]">
                            当前登录
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold text-[#475569]">
                        <span>XP：<strong className="text-[#16A34A]">{u.xp}</strong></span>
                        <span>打卡：<strong>{u.streak} 天</strong></span>
                        <span>过关：<strong>{u.completedLessons}</strong></span>
                        <span>已学词：<strong>{u.wordsPracticed}</strong></span>
                        <span>错题/归档：<strong>{u.mistakesCount}/{u.resolvedMistakesCount}</strong></span>
                        <span>设备：<strong>{u.activeSessions}</strong></span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap gap-x-4 text-[11px] font-bold text-[#94A3B8]">
                        <span>注册：{formatDate(u.createdAt)}</span>
                        <span>最近同步：{u.progressUpdatedAt ? formatDate(u.progressUpdatedAt) : '尚未同步'}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setResetTarget(u);
                          setNewPassword('');
                        }}
                        className="flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#334155] hover:border-[#38BDF8] hover:text-[#0369A1]"
                      >
                        <KeyRound className="h-3.5 w-3.5" /> 改密
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || u.activeSessions === 0}
                        onClick={() =>
                          void handleAction(
                            u.id,
                            async () => {
                              const r = await adminRevokeSessions(u.id);
                              if (r.revoked === 0) return;
                            },
                            `已将 @${u.username} 强制下线`,
                          )
                        }
                        className="flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#334155] hover:border-[#F59E0B] hover:text-[#B45309] disabled:opacity-40"
                      >
                        <LogOut className="h-3.5 w-3.5" /> 下线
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
                            className="flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#334155] hover:border-[#6366F1] hover:text-[#4338CA]"
                          >
                            <Shield className="h-3.5 w-3.5" /> {u.isAdmin ? '去管理' : '设管理'}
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
                                u.disabled ? `已重新启用 @${u.username}` : `已停用 @${u.username}`,
                              )
                            }
                            className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold ${
                              u.disabled
                                ? 'border-[#86EFAC] bg-[#F0FDF4] text-[#15803D]'
                                : 'border-[#FCD34D] bg-[#FFFBEB] text-[#B45309]'
                            }`}
                          >
                            <Ban className="h-3.5 w-3.5" /> {u.disabled ? '启用' : '停用'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setDeleteTarget(u)}
                            className="flex items-center gap-1 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs font-extrabold text-[#B91C1C] hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> 删除
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border-2 border-[#E5E9F0] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-black text-[#1F2937]">重置 @{resetTarget.username} 的密码</h3>
              <button type="button" onClick={() => setResetTarget(null)} className="text-[#94A3B8]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs font-bold text-[#64748B]">重置后该账号现有登录设备会自动下线。</p>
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
                className="w-full rounded-2xl border-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm font-bold outline-none focus:border-[#1CB0F6] focus:bg-white"
              />
              <button type="submit" disabled={busyId === resetTarget.id} className="duo-btn duo-btn-blue w-full py-2.5 text-sm">
                确认重置密码
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border-2 border-[#FECACA] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black text-[#B91C1C]">确认删除 @{deleteTarget.username}？</h3>
            <p className="mt-2 text-xs font-bold text-[#64748B]">
              将永久清除该用户的账号、登录会话和云端学习进度（不可恢复）。
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="duo-btn duo-btn-outline flex-1 py-2.5 text-sm"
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
                className="flex-1 rounded-2xl bg-[#DC2626] py-2.5 text-sm font-black text-white shadow-sm hover:bg-[#B91C1C]"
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
