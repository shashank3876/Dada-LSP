'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import PortalNav from '@/components/layout/PortalNav';
import HeaderUserMenu from '@/components/layout/HeaderUserMenu';
import NotificationBell from '@/components/layout/NotificationBell';
import { apiRequest } from '@/lib/api';

export default function EmployeeLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [inOnboardingMode, setInOnboardingMode] = useState(false);
  const [kycStatusLoaded, setKycStatusLoaded] = useState(false);
  const [kycCompleted, setKycCompleted] = useState(false);
  const [orgName, setOrgName] = useState('Corporate Employer');

  const evaluateOnboardingMode = useCallback(() => {
    if (typeof window === 'undefined') return;
    const isOnboardingPath =
      pathname === '/employee/undertaking' || pathname === '/employee/kyc';
    const hasQueryFlag = new URLSearchParams(window.location.search).get('onboarding') === '1';
    const hasStorageFlag = sessionStorage.getItem('dada_post_reg_onboarding') === '1';
    if (hasQueryFlag && !hasStorageFlag) {
      sessionStorage.setItem('dada_post_reg_onboarding', '1');
    }
    setInOnboardingMode(Boolean(isOnboardingPath && (hasQueryFlag || hasStorageFlag)));
  }, [pathname]);

  const loadStatus = useCallback(async () => {
    try {
      const [kycSession, me] = await Promise.all([
        apiRequest('/kyc/session').catch(() => null),
        apiRequest('/auth/me').catch(() => null),
      ]);
      if (kycSession) {
        setKycCompleted(
          kycSession.status === 'KYC_VERIFIED' || kycSession.status === 'KYC_COMPLETED',
        );
        setKycStatusLoaded(true);
      }
      if (me?.organization?.name) {
        setOrgName(me.organization.name);
      }
    } catch {
      // Leave defaults gracefully when session is unauthenticated
    }
  }, []);

  useEffect(() => {
    evaluateOnboardingMode();
    loadStatus();

    const handleOnboardingChanged = () => evaluateOnboardingMode();
    const handleKycUpdated = () => loadStatus();

    window.addEventListener('dada-onboarding-changed', handleOnboardingChanged);
    window.addEventListener('dada-kyc-updated', handleKycUpdated);
    return () => {
      window.removeEventListener('dada-onboarding-changed', handleOnboardingChanged);
      window.removeEventListener('dada-kyc-updated', handleKycUpdated);
    };
  }, [evaluateOnboardingMode, loadStatus]);

  return (
    <div
      className={
        inOnboardingMode ? 'min-h-screen bg-slate-50 flex flex-col' : 'flex min-h-screen bg-slate-50'
      }
    >
      {!inOnboardingMode && (
        <PortalNav portalType="EMPLOYEE" showKycNav={kycStatusLoaded && !kycCompleted} />
      )}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {inOnboardingMode ? (
          <header className="min-h-16 py-2 bg-white border-b border-slate-200 px-6 md:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500 text-dada-950 flex items-center justify-center font-extrabold text-base shadow shrink-0">
                D
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-dada-950 tracking-tight truncate">
                  MintBridge • Employee Onboarding
                </div>
                <div className="text-[11px] font-medium text-slate-500 truncate">{orgName}</div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <HeaderUserMenu />
            </div>
          </header>
        ) : (
          <header className="min-h-16 py-2 bg-white border-b border-slate-200 px-8 flex items-center justify-between gap-4">
            <div className="text-xs font-semibold text-slate-500 truncate">
              {orgName} • Employee Self-Service
            </div>
            <div className="flex items-center gap-4">
              {kycStatusLoaded &&
                (kycCompleted ? (
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span className="text-xs font-bold text-slate-700">Digital KYC Verified</span>
                  </div>
                ) : (
                  <Link
                    href="/employee/kyc"
                    className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors"
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                    <span className="text-xs font-bold text-amber-800">KYC Pending — Complete Now</span>
                  </Link>
                ))}
              <NotificationBell />
              <HeaderUserMenu />
            </div>
          </header>
        )}
        <main className={inOnboardingMode ? 'p-6 md:p-8 flex-1' : 'p-8'}>{children}</main>
      </div>
    </div>
  );
}
