'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Clock, LogOut } from 'lucide-react';
import { clearAuthToken, expireAuthSession } from '@/lib/api';
import {
  AUTH_CHANGED_EVENT,
  AUTH_TOKEN_KEY,
  getLastActivityTimestamp,
  getRemainingSessionMs,
  getSessionTimeoutMs,
  getSessionWarningMs,
  hasRecentSessionExpiredFlag,
  hasSessionExpiredNotice,
  isSessionIdleExpired,
  markSessionExpiredNotice,
  recordSessionActivity,
  SESSION_EXPIRED_EVENT,
  SESSION_LAST_ACTIVITY_KEY,
} from '@/lib/session';

const PORTAL_PREFIXES = ['/employee', '/hr', '/admin'];
const ACTIVITY_EVENTS = [
  'pointerdown',
  'mousemove',
  'keydown',
  'wheel',
  'scroll',
  'touchstart',
] as const;
const ACTIVITY_WRITE_THROTTLE_MS = 1000;

function isPortalRoute(pathname: string): boolean {
  return PORTAL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function formatCountdown(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function SessionTimeoutGuard() {
  const pathname = usePathname() || '/';
  const router = useRouter();

  const [showWarning, setShowWarning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [hasSession, setHasSession] = useState(false);

  const showWarningRef = useRef(false);
  const lastWriteRef = useRef(0);
  const isHandlingExpiryRef = useRef(false);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const performExpiryLogout = useCallback(
    (reason: 'expired' | 'manual' = 'expired') => {
      if (isHandlingExpiryRef.current) return;
      isHandlingExpiryRef.current = true;

      showWarningRef.current = false;
      setShowWarning(false);
      setHasSession(false);

      const currentPath = pathnameRef.current;

      if (reason === 'expired') {
        if (typeof window !== 'undefined' && localStorage.getItem(AUTH_TOKEN_KEY)) {
          expireAuthSession();
        } else {
          markSessionExpiredNotice();
        }

        if (currentPath !== '/login') {
          router.replace('/login?reason=session_expired');
        }
        return;
      }

      if (isPortalRoute(currentPath)) {
        router.replace('/login');
      }
    },
    [router],
  );

  const syncSessionState = useCallback(() => {
    if (typeof window === 'undefined') return;

    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) {
      showWarningRef.current = false;
      setShowWarning(false);
      setHasSession(false);

      if (hasSessionExpiredNotice() && isPortalRoute(pathnameRef.current)) {
        router.replace('/login?reason=session_expired');
      }
      return;
    }

    setHasSession(true);
    isHandlingExpiryRef.current = false;

    if (getLastActivityTimestamp() === null) {
      const now = recordSessionActivity();
      lastWriteRef.current = now;
    }

    const timeoutMs = getSessionTimeoutMs();
    const warningMs = getSessionWarningMs(timeoutMs);
    const remainingMs = getRemainingSessionMs(Date.now(), timeoutMs);

    if (remainingMs <= 0) {
      performExpiryLogout('expired');
      return;
    }

    if (remainingMs <= warningMs) {
      showWarningRef.current = true;
      setShowWarning(true);
      setRemainingSeconds(Math.max(1, Math.ceil(remainingMs / 1000)));
    } else if (showWarningRef.current) {
      showWarningRef.current = false;
      setShowWarning(false);
    }
  }, [performExpiryLogout, router]);

  useEffect(() => {
    syncSessionState();
  }, [pathname, syncSessionState]);

  useEffect(() => {
    const handleAuthChanged = () => {
      syncSessionState();
    };

    const handleSessionExpired = () => {
      performExpiryLogout('expired');
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncSessionState();
      }
    };

    const handleFocus = () => {
      syncSessionState();
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === AUTH_TOKEN_KEY && !e.newValue) {
        performExpiryLogout(hasRecentSessionExpiredFlag() ? 'expired' : 'manual');
        return;
      }

      if (e.key === AUTH_TOKEN_KEY && e.newValue) {
        isHandlingExpiryRef.current = false;
        syncSessionState();
        return;
      }

      if (e.key === SESSION_LAST_ACTIVITY_KEY && e.newValue) {
        syncSessionState();
      }
    };

    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('storage', handleStorage);
    };
  }, [performExpiryLogout, syncSessionState]);

  useEffect(() => {
    if (!hasSession) return;

    const intervalId = window.setInterval(syncSessionState, 1000);

    const handleUserActivity = () => {
      if (!localStorage.getItem(AUTH_TOKEN_KEY)) return;

      if (isSessionIdleExpired()) {
        performExpiryLogout('expired');
        return;
      }

      if (showWarningRef.current) {
        return;
      }

      const now = Date.now();
      if (now - lastWriteRef.current >= ACTIVITY_WRITE_THROTTLE_MS) {
        lastWriteRef.current = recordSessionActivity(now);
      }
    };

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, handleUserActivity, {
        capture: true,
        passive: true,
      });
    }

    return () => {
      window.clearInterval(intervalId);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleUserActivity, true);
      }
    };
  }, [hasSession, performExpiryLogout, syncSessionState]);

  const handleStayLoggedIn = () => {
    if (isSessionIdleExpired()) {
      performExpiryLogout('expired');
      return;
    }

    const now = recordSessionActivity();
    lastWriteRef.current = now;
    showWarningRef.current = false;
    setShowWarning(false);
  };

  const handleLogoutNow = () => {
    showWarningRef.current = false;
    setShowWarning(false);
    setHasSession(false);
    clearAuthToken();
    router.replace('/login');
  };

  if (!showWarning) return null;

  const warningWindowSeconds = Math.max(1, Math.ceil(getSessionWarningMs() / 1000));
  const progressPct = Math.min(
    100,
    Math.max(0, (remainingSeconds / warningWindowSeconds) * 100),
  );

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-timeout-title"
        aria-describedby="session-timeout-desc"
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-lifecycle-step-in"
      >
        <div className="p-6">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2
                id="session-timeout-title"
                className="text-base font-bold text-slate-900 leading-snug"
              >
                Your session is about to expire
              </h2>
              <p
                id="session-timeout-desc"
                className="mt-1.5 text-xs text-slate-600 leading-relaxed"
              >
                You have been inactive for a while. For your security, you will be
                automatically logged out in{' '}
                <span className="font-bold text-amber-700 tabular-nums">
                  {formatCountdown(remainingSeconds)}
                </span>{' '}
                ({remainingSeconds}s).
              </p>

              <div className="mt-4 h-1.5 w-full rounded-full bg-amber-100 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all duration-1000 ease-linear"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleLogoutNow}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log Out Now</span>
          </button>
          <button
            type="button"
            onClick={handleStayLoggedIn}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors shadow-sm"
          >
            Stay Logged In
          </button>
        </div>
      </div>
    </div>
  );
}
