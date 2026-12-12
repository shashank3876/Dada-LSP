'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FloatingWhatsApp from '@/components/common/FloatingWhatsApp';

const PORTAL_PREFIXES = ['/employee', '/hr', '/admin'];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPortalRoute = PORTAL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  return (
    <>
      {!isPortalRoute && <Navbar />}
      <main className="flex-grow">{children}</main>
      {!isPortalRoute && <Footer />}
      <FloatingWhatsApp />
    </>
  );
}
