'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, X } from 'lucide-react';
import { clearAuthToken } from '@/lib/api';

const GUARD_FLAG = '__portalBackGuard';

type NavigatorWithActivation = Navigator & {
  userActivation?: {
    hasBeenActive?: boolean;
  };
};

export default function PortalBackLogoutGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const [showModal, setShowModal] = useState(false);
  const isLoggingOutRef = useRef(false);
  const armedWithGestureRef = useRef(false);

  const pushGuardEntry = useCallback((force = false) => {
    if (typeof window === 'undefined') return;

    const currentState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};

    if (!force && currentState[GUARD_FLAG]) {
      return;
    }

    // Preserve Next.js App Router internal history fields (__NA, tree, etc.)
    window.history.pushState(
      { ...currentState, [GUARD_FLAG]: true },
      '',
      window.location.href,
    );

    const nav = navigator as NavigatorWithActivation;
    if (nav.userActivation?.hasBeenActive) {
      armedWithGestureRef.current = true;
    }
  }, []);

  useEffect(() => {
    pushGuardEntry(false);

    const nav = navigator as NavigatorWithActivation;
    if (
      armedWithGestureRef.current ||
      !nav.userActivation ||
      nav.userActivation.hasBeenActive
    ) {
      return;
    }

    // Chrome's History Manipulation Intervention can skip pushState entries added
    // before the first user gesture on a hard-refreshed page. Re-arm once on first input.
    const armOnFirstGesture = () => {
      window.removeEventListener('pointerdown', armOnFirstGesture, true);
      window.removeEventListener('keydown', armOnFirstGesture, true);
      armedWithGestureRef.current = true;
      pushGuardEntry(true);
    };

    window.addEventListener('pointerdown', armOnFirstGesture, {
      capture: true,
      passive: true,
    });
    window.addEventListener('keydown', armOnFirstGesture, {
      capture: true,
      passive: true,
    });

    return () => {
      window.removeEventListener('pointerdown', armOnFirstGesture, true);
      window.removeEventListener('keydown', armOnFirstGesture, true);
    };
  }, [pathname, pushGuardEntry]);

  useEffect(() => {
    const handlePopState = () => {
      if (isLoggingOutRef.current) return;
      pushGuardEntry(false);
      setShowModal(true);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [pushGuardEntry]);

  useEffect(() => {
    if (!showModal) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowModal(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showModal]);

  const handleStay = () => {
    setShowModal(false);
  };

  const handleConfirmLogout = () => {
    isLoggingOutRef.current = true;
    setShowModal(false);
    clearAuthToken();
    router.replace('/login');
  };

  if (!showModal) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={handleStay}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="portal-back-logout-title"
        aria-describedby="portal-back-logout-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-lifecycle-step-in"
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="portal-back-logout-title"
                  className="text-base font-bold text-slate-900 leading-snug"
                >
                  Do you want to logout of the application?
                </h2>
                <p
                  id="portal-back-logout-desc"
                  className="mt-1.5 text-xs text-slate-600 leading-relaxed"
                >
                  Going back will end your current portal session and redirect
                  you to the sign-in page.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleStay}
              aria-label="Close"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleStay}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 transition-colors"
          >
            Stay Logged In
          </button>
          <button
            type="button"
            onClick={handleConfirmLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors shadow-sm"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Yes, Log Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
