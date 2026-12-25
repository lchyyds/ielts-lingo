import { UserProgress } from '../types';

export interface CloudUser {
  id: string;
  username: string;
  displayName: string;
  isAdmin?: boolean;
  createdAt: number;
}

export interface AdminOverview {
  me: { id: string; username: string; displayName: string };
  onlineWindowSeconds: number;
  serverTime: number;
  stats: {
    totalUsers: number;
    disabledUsers: number;
    adminUsers: number;
    newUsers24h: number;
    onlineUsers: number;
    activeUsers24h: number;
    activeSessions: number;
    totalSyncedXp: number;
    totalCompletedLessons: number;
    totalSyncedWords: number;
  };
}

export interface AdminUserRow {
  id: string;
  username: string;
  displayName: string;
  isAdmin: boolean;
  disabled: boolean;
  isOnline: boolean;
  lastSeenAt: number;
  createdAt: number;
  activeSessions: number;
  progressUpdatedAt: number;
  xp: number;
  streak: number;
  completedLessons: number;
  wordsPracticed: number;
  mistakesCount: number;
  resolvedMistakesCount: number;
}

export type SyncState = 'unavailable' | 'checking' | 'signed_out' | 'syncing' | 'synced' | 'error';

const BASE = import.meta.env.BASE_URL || '/';

function apiUrl(route: string): string {
  const clean = route.replace(/^\/+/, '');
  return `${BASE}api/${clean}`;
}

async function requestJson<T>(route: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(apiUrl(route), {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
    ...init,
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `请求失败 (${res.status})`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function checkCloudHealth(): Promise<boolean> {
  try {
    const res = await fetch(apiUrl('health'), {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean; service?: string };
    return Boolean(data?.ok && data?.service === 'ieltslingo');
  } catch {
    return false;
  }
}

export async function fetchCurrentUser(): Promise<{ user: CloudUser; progressUpdatedAt: number } | null> {
  try {
    return await requestJson<{ user: CloudUser; progressUpdatedAt: number }>('auth/me', {
      method: 'GET',
      cache: 'no-store',
    });
  } catch (err) {
    if ((err as { status?: number }).status === 401) return null;
    throw err;
  }
}

export async function loginCloud(username: string, password: string): Promise<{ user: CloudUser; progressUpdatedAt: number }> {
  return requestJson('auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function registerCloud(
  username: string,
  password: string,
  displayName?: string,
): Promise<{ user: CloudUser }> {
  return requestJson('auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password, displayName }),
  });
}

export async function logoutCloud(): Promise<void> {
  await requestJson('auth/logout', { method: 'POST' });
}

export async function changeCloudPassword(oldPassword: string, newPassword: string): Promise<void> {
  await requestJson('auth/password', {
    method: 'POST',
    body: JSON.stringify({ oldPassword, newPassword }),
  });
}

export async function fetchCloudProgress(): Promise<{
  progress: Partial<UserProgress> | null;
  version: number;
  updatedAt: number;
}> {
  return requestJson('progress', {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function pushCloudProgress(
  progress: UserProgress,
): Promise<{ ok: boolean; version: number; updatedAt: number }> {
  return requestJson('progress', {
    method: 'PUT',
    body: JSON.stringify({ progress }),
  });
}

export async function sendCloudHeartbeat(): Promise<void> {
  await requestJson('heartbeat', { method: 'POST' });
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  return requestJson('admin/overview', { method: 'GET', cache: 'no-store' });
}

export async function fetchAdminUsers(query = ''): Promise<{ list: AdminUserRow[]; serverTime: number }> {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  return requestJson(`admin/users${qs}`, { method: 'GET', cache: 'no-store' });
}

export async function adminResetPassword(userId: string, newPassword: string): Promise<void> {
  await requestJson(`admin/users/${encodeURIComponent(userId)}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  });
}

export async function adminRevokeSessions(userId: string): Promise<{ ok: boolean; revoked: number }> {
  return requestJson(`admin/users/${encodeURIComponent(userId)}/revoke-sessions`, {
    method: 'POST',
  });
}

export async function adminToggleAdmin(userId: string): Promise<{ ok: boolean; isAdmin: boolean }> {
  return requestJson(`admin/users/${encodeURIComponent(userId)}/toggle-admin`, {
    method: 'POST',
  });
}

export async function adminToggleDisabled(userId: string): Promise<{ ok: boolean; disabled: boolean }> {
  return requestJson(`admin/users/${encodeURIComponent(userId)}/toggle-disabled`, {
    method: 'POST',
  });
}

export async function adminDeleteUser(userId: string): Promise<void> {
  await requestJson(`admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}

export function scoreProgress(p: UserProgress | null | undefined): number {
  if (!p) return 0;
  return (
    (p.xp || 0) +
    Object.keys(p.completedLessons || {}).length * 10 +
    Object.keys(p.wordProgress || {}).length * 5 +
    (p.mistakes?.length || 0) * 3 +
    (p.resolvedMistakes?.length || 0) * 3
  );
}

export { mergeProgress } from './progressMerge';

export function progressHasData(p: UserProgress | null | undefined): boolean {
  if (!p) return false;
  return (
    p.xp > 0 ||
    Object.keys(p.completedLessons || {}).length > 0 ||
    Object.keys(p.wordProgress || {}).length > 0 ||
    (p.mistakes?.length || 0) > 0 ||
    (p.resolvedMistakes?.length || 0) > 0
  );
}
