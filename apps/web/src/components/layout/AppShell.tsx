'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FloatingWhatsApp from '@/components/common/FloatingWhatsApp';
import PortalBackLogoutGuard from '@/components/layout/PortalBackLogoutGuard';
import SessionTimeoutGuard from '@/components/layout/SessionTimeoutGuard';

const PORTAL_PREFIXES = ['/employee', '/hr', '/admin'];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPortalRoute = PORTAL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  return (
    <>
      <SessionTimeoutGuard />
      {isPortalRoute && <PortalBackLogoutGuard />}
      {!isPortalRoute && <Navbar />}
      <main className="flex-grow">{children}</main>
      {!isPortalRoute && <Footer />}
      <FloatingWhatsApp />
    </>
  );
}
