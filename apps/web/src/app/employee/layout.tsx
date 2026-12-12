'use client';

import React from 'react';
import PortalNav from '@/components/layout/PortalNav';
import HeaderUserMenu from '@/components/layout/HeaderUserMenu';
import NotificationBell from '@/components/layout/NotificationBell';

export default function EmployeeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <PortalNav portalType="EMPLOYEE" />
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="min-h-16 py-2 bg-white border-b border-slate-200 px-8 flex items-center justify-between gap-4">
          <div className="text-xs font-semibold text-slate-500">
            TechCorp Solutions India Pvt Ltd • Employee Self-Service
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span className="text-xs font-bold text-slate-700">Digital KYC Verified</span>
            </div>
            <NotificationBell />
            <HeaderUserMenu />
          </div>
        </header>
        <main className="p-8">{children}</main>
      </div>
    </div>
  );
}
