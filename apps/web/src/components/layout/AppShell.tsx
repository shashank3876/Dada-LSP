'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FloatingWhatsApp from '@/components/common/FloatingWhatsApp';
import { getAuthToken } from '@/lib/api';

const PORTAL_PREFIXES = ['/employee', '/hr', '/admin'];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPortalRoute = PORTAL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    const syncAuthState = () => {
      setIsLoggedIn(Boolean(getAuthToken()));
    };

    syncAuthState();
    window.addEventListener('dada-auth-changed', syncAuthState);
    window.addEventListener('storage', syncAuthState);

    return () => {
      window.removeEventListener('dada-auth-changed', syncAuthState);
      window.removeEventListener('storage', syncAuthState);
    };
  }, [pathname]);

  const hidePublicChrome = isLoggedIn || isPortalRoute;

  return (
    <>
      {!hidePublicChrome && <Navbar />}
      <main className="flex-grow">{children}</main>
      {!hidePublicChrome && <Footer />}
      <FloatingWhatsApp />
    </>
  );
}
