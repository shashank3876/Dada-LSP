export const AUTH_TOKEN_KEY = 'dada_auth_token';
export const USER_PROFILE_KEY = 'dada_user_profile';
export const SESSION_LAST_ACTIVITY_KEY = 'dada_last_activity_at';
export const SESSION_EXPIRED_AT_KEY = 'dada_session_expired_at';
export const SESSION_EXPIRED_NOTICE_KEY = 'dada_session_expired';

export const AUTH_CHANGED_EVENT = 'dada-auth-changed';
export const SESSION_EXPIRED_EVENT = 'dada-session-expired';

export const DEFAULT_SESSION_TIMEOUT_MS = 5 * 60 * 1000;
export const DEFAULT_SESSION_WARNING_MS = 60 * 1000;

function readStorageItem(storage: Storage | undefined, key: string): string | null {
  if (typeof window === 'undefined' || !storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageItem(storage: Storage | undefined, key: string, value: string): void {
  if (typeof window === 'undefined' || !storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode access errors
  }
}

function removeStorageItem(storage: Storage | undefined, key: string): void {
  if (typeof window === 'undefined' || !storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

function parsePositiveTimestamp(raw: string | null): number | null {
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function getSessionTimeoutMs(): number {
  const configured = Number(process.env.NEXT_PUBLIC_SESSION_TIMEOUT_MS);
  if (Number.isFinite(configured) && configured >= 1000) {
    return configured;
  }
  return DEFAULT_SESSION_TIMEOUT_MS;
}

export function getSessionWarningMs(timeoutMs = getSessionTimeoutMs()): number {
  return Math.min(DEFAULT_SESSION_WARNING_MS, Math.floor(timeoutMs / 2));
}

export function getLastActivityTimestamp(): number | null {
  if (typeof window === 'undefined') return null;
  return parsePositiveTimestamp(readStorageItem(window.localStorage, SESSION_LAST_ACTIVITY_KEY));
}

export function recordSessionActivity(timestamp = Date.now()): number {
  if (typeof window !== 'undefined') {
    writeStorageItem(window.localStorage, SESSION_LAST_ACTIVITY_KEY, String(timestamp));
  }
  return timestamp;
}

export function clearSessionActivity(): void {
  if (typeof window === 'undefined') return;
  removeStorageItem(window.localStorage, SESSION_LAST_ACTIVITY_KEY);
}

export function getRemainingSessionMs(
  now = Date.now(),
  timeoutMs = getSessionTimeoutMs(),
): number {
  const lastActivity = getLastActivityTimestamp();
  if (lastActivity === null) {
    return timeoutMs;
  }
  const elapsed = Math.max(0, now - lastActivity);
  return Math.max(0, timeoutMs - elapsed);
}

export function isSessionIdleExpired(
  now = Date.now(),
  timeoutMs = getSessionTimeoutMs(),
): boolean {
  const lastActivity = getLastActivityTimestamp();
  if (lastActivity === null) {
    return false;
  }
  return now - lastActivity >= timeoutMs;
}

export function markSessionExpiredNotice(): void {
  if (typeof window === 'undefined') return;
  writeStorageItem(window.sessionStorage, SESSION_EXPIRED_NOTICE_KEY, '1');
}

export function hasSessionExpiredNotice(): boolean {
  if (typeof window === 'undefined') return false;
  return readStorageItem(window.sessionStorage, SESSION_EXPIRED_NOTICE_KEY) === '1';
}

export function consumeSessionExpiredNotice(): boolean {
  if (typeof window === 'undefined') return false;
  const isSet = hasSessionExpiredNotice();
  if (isSet) {
    removeStorageItem(window.sessionStorage, SESSION_EXPIRED_NOTICE_KEY);
  }
  return isSet;
}

export function clearSessionExpiredAt(): void {
  if (typeof window === 'undefined') return;
  removeStorageItem(window.localStorage, SESSION_EXPIRED_AT_KEY);
}

export function markSessionExpiredAt(timestamp = Date.now()): void {
  if (typeof window === 'undefined') return;
  writeStorageItem(window.localStorage, SESSION_EXPIRED_AT_KEY, String(timestamp));
}

export function hasRecentSessionExpiredFlag(now = Date.now(), windowMs = 60_000): boolean {
  if (typeof window === 'undefined') return false;
  const expiredAt = parsePositiveTimestamp(
    readStorageItem(window.localStorage, SESSION_EXPIRED_AT_KEY),
  );
  if (expiredAt === null) return false;
  return Math.abs(now - expiredAt) <= windowMs;
}
