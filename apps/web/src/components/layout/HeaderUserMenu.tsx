'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { clearAuthToken } from '@/lib/api';

interface UserProfile {
  fullName?: string;
  email?: string;
  organizationName?: string;
}

export default function HeaderUserMenu() {
  const router = useRouter();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem('dada_user_profile');
    if (raw) {
      try {
        setUserProfile(JSON.parse(raw));
      } catch (e) {}
    }
  }, []);

  const handleLogout = () => {
    clearAuthToken();
    router.push('/login');
  };

  return (
    <div className="flex items-center gap-3 pl-4 border-l border-slate-200">
      <div className="text-right leading-tight max-w-[260px]">
        <div className="text-xs font-bold text-slate-900 truncate">
          {userProfile?.fullName || 'Logged In User'}
        </div>
        <div className="text-[11px] text-slate-500 truncate">
          {userProfile?.email}
        </div>
        {userProfile?.organizationName && (
          <div className="text-[10px] text-emerald-600 font-semibold truncate">
            {userProfile.organizationName}
          </div>
        )}
      </div>

      <button
        onClick={handleLogout}
        className="flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition-all border border-slate-200 hover:border-rose-200 shrink-0"
      >
        <LogOut className="w-3.5 h-3.5" />
        <span>Sign Out</span>
      </button>
    </div>
  );
}
