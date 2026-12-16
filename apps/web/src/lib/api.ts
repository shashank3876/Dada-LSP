/**
 * Dada Advisory Client API Layer
 * Connects to NestJS Backend (http://localhost:3001) with automatic token inclusion
 */

import {
  AUTH_CHANGED_EVENT,
  AUTH_TOKEN_KEY,
  clearSessionActivity,
  clearSessionExpiredAt,
  consumeSessionExpiredNotice,
  getLastActivityTimestamp,
  isSessionIdleExpired,
  markSessionExpiredAt,
  markSessionExpiredNotice,
  recordSessionActivity,
  SESSION_EXPIRED_EVENT,
  USER_PROFILE_KEY,
} from '@/lib/session';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export function expireAuthSession() {
  if (typeof window === 'undefined') return;
  markSessionExpiredNotice();
  markSessionExpiredAt();
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(USER_PROFILE_KEY);
  clearSessionActivity();
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  if (!token) return null;

  if (isSessionIdleExpired()) {
    expireAuthSession();
    return null;
  }

  if (getLastActivityTimestamp() === null) {
    recordSessionActivity();
  }

  return token;
}

export function setAuthToken(token: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    recordSessionActivity();
    clearSessionExpiredAt();
    consumeSessionExpiredNotice();
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
  }
}

export function clearAuthToken() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(USER_PROFILE_KEY);
    clearSessionActivity();
    clearSessionExpiredAt();
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
  }
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    const message =
      errorBody.error?.message ||
      errorBody.message ||
      `Request failed with status ${res.status}`;
    throw new Error(message);
  }

  return res.json();
}
