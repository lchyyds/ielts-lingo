import { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  changeCloudPassword,
  CloudUser,
  loginCloud,
  registerCloud,
  SyncState,
} from '../utils/cloudSync';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  user: CloudUser | null;
  syncState: SyncState;
  lastSyncedAt: number;
  syncError: string;
  onAuthenticated: (user: CloudUser) => Promise<void>;
  onLogout: () => Promise<void>;
  onManualSync: () => Promise<void>;
  onOpenAdmin?: () => void;
}

function formatSyncTime(ts: number): string {
  if (!ts) return '尚未同步';
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}:${ss}`;
}

export function AuthModal({
  open,
  onClose,
  user,
  syncState,
  lastSyncedAt,
  syncError,
  onAuthenticated,
  onLogout,
  onManualSync,
  onOpenAdmin,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showPwdForm, setShowPwdForm] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await loginCloud(username.trim(), password);
        await onAuthenticated(res.user);
      } else {
        const res = await registerCloud(username.trim(), password, displayName.trim() || undefined);
        await onAuthenticated(res.user);
      }
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await changeCloudPassword(oldPwd, newPwd);
      setOldPwd('');
      setNewPwd('');
      setShowPwdForm(false);
      setNotice('密码修改成功');
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改密码失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border-2 border-[#E5E9F0] bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#DDF4FF] text-[#117EB5]">
              {syncState === 'unavailable' ? <CloudOff className="h-5 w-5" /> : <Cloud className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-lg font-black text-[#1F2937]">
                {user ? '云端账号与同步' : '登录同步云端记忆'}
              </h2>
              <p className="text-xs font-bold text-[#64748B]">
                手机与电脑登录同一账号，进度与错题自动默认保存
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#475569]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {syncState === 'unavailable' ? (
          <div className="rounded-2xl border-2 border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm font-bold text-[#92400E]">
            当前访问地址为纯静态本地模式（未连接云端后端），进度仍自动保存在本机浏览器与 IndexedDB 中。
            请访问你的阿里云服务器地址以开启账号登录与多端同步。
          </div>
        ) : user ? (
          <div className="space-y-4">
            <div className="rounded-2xl border-2 border-[#BBF7D0] bg-[#F0FDF4] p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#58CC02] text-white">
                  <UserCheck className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-black text-[#166534]">{user.displayName}</div>
                  <div className="text-xs font-bold text-[#15803D]">账号：@{user.username}</div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#BBF7D0] pt-3 text-xs font-bold text-[#166534]">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#58CC02]" />
                  {syncState === 'syncing'
                    ? '正在同步…'
                    : syncState === 'error'
                      ? `同步失败：${syncError || '请稍后重试'}`
                      : '已自动同步至云端'}
                </span>
                <span className="text-[#15803D]">{formatSyncTime(lastSyncedAt)}</span>
              </div>
            </div>

            {notice && (
              <div className="rounded-xl bg-[#E7FAD6] px-3 py-2 text-xs font-extrabold text-[#2D6A00]">
                {notice}
              </div>
            )}
            {error && (
              <div className="rounded-xl bg-[#FFF0F0] px-3 py-2 text-xs font-extrabold text-[#C81E1E]">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={syncState === 'syncing'}
                onClick={() => void onManualSync()}
                className="duo-btn duo-btn-blue flex items-center justify-center gap-1.5 py-2.5 text-sm"
              >
                <RefreshCw className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                立即同步
              </button>
              <button
                type="button"
                onClick={() => setShowPwdForm((v) => !v)}
                className="duo-btn duo-btn-outline flex items-center justify-center gap-1.5 py-2.5 text-sm text-[#475569]"
              >
                <KeyRound className="h-4 w-4" />
                修改密码
              </button>
            </div>

            {showPwdForm && (
              <form onSubmit={handleChangePwd} className="space-y-2.5 rounded-2xl border-2 border-[#E5E9F0] bg-[#F8FAFC] p-3.5">
                <input
                  type="password"
                  required
                  value={oldPwd}
                  onChange={(e) => setOldPwd(e.target.value)}
                  placeholder="当前密码"
                  className="w-full rounded-xl border-2 border-[#E2E8F0] bg-white px-3 py-2 text-sm font-bold outline-none focus:border-[#1CB0F6]"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  placeholder="新密码（至少 6 位）"
                  className="w-full rounded-xl border-2 border-[#E2E8F0] bg-white px-3 py-2 text-sm font-bold outline-none focus:border-[#1CB0F6]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="duo-btn duo-btn-green w-full py-2 text-sm"
                >
                  {submitting ? '提交中…' : '确认修改'}
                </button>
              </form>
            )}

            {user.isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdmin();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#BFDBFE] bg-[#EFF6FF] py-2.5 text-sm font-black text-[#1D4ED8] transition hover:bg-[#DBEAFE]"
              >
                <ShieldCheck className="h-4 w-4" />
                进入管理后台（查看在线/用户）
              </button>
            )}

            <button
              type="button"
              onClick={async () => {
                await onLogout();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-[#FECACA] bg-[#FEF2F2] py-2.5 text-sm font-extrabold text-[#B91C1C] transition hover:bg-[#FEE2E2]"
            >
              <LogOut className="h-4 w-4" />
              退出登录（保留本机缓存）
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-2 rounded-2xl bg-[#F1F5F9] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`rounded-xl py-2 text-sm font-extrabold transition ${
                  mode === 'login' ? 'bg-white text-[#117EB5] shadow-sm' : 'text-[#64748B]'
                }`}
              >
                登录
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`rounded-xl py-2 text-sm font-extrabold transition ${
                  mode === 'register' ? 'bg-white text-[#117EB5] shadow-sm' : 'text-[#64748B]'
                }`}
              >
                注册新账号
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-extrabold text-[#475569]">用户名</label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="例如：lch（2–24 位）"
                className="w-full rounded-2xl border-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm font-bold outline-none focus:border-[#1CB0F6] focus:bg-white"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-extrabold text-[#475569]">昵称（选填）</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="例如：昌浩"
                  className="w-full rounded-2xl border-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm font-bold outline-none focus:border-[#1CB0F6] focus:bg-white"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-extrabold text-[#475569]">密码</label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'login' ? '输入密码' : '至少 6 位'}
                className="w-full rounded-2xl border-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm font-bold outline-none focus:border-[#1CB0F6] focus:bg-white"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-extrabold text-[#B91C1C]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="duo-btn duo-btn-green w-full py-3 text-base"
            >
              {submitting ? '请稍候…' : mode === 'login' ? '登录并同步进度' : '创建账号并开启云同步'}
            </button>

            <p className="text-center text-[11px] font-bold text-[#94A3B8]">
              {mode === 'login'
                ? '登录后将自动合并本机与云端更丰富的学习记录，不丢任何进度。'
                : '注册后你当前的本机练习记录会自动备份到云端账号。'}
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
