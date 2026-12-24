'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Lock, Mail, ArrowRight, UserCheck, Shield, KeyRound, AlertCircle, Building2, UserPlus, LogIn, Eye, EyeOff, Check, X, Clock, Phone, MessageCircle, CheckCircle2 } from 'lucide-react';
import { apiRequest, setAuthToken } from '@/lib/api';
import { REGISTRATION_CONSENTS } from '@/lib/registration-consents';
import { consumeSessionExpiredNotice } from '@/lib/session';

export default function LoginPage() {
  const router = useRouter();
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');

  // Login states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('DadaDemo@2026');
  const [showPassword, setShowPassword] = useState(false);

  // Employee Registration states
  const [regStep, setRegStep] = useState<'IDENTIFY' | 'VERIFY_OTP'>('IDENTIFY');
  const [regOrgCode, setRegOrgCode] = useState('TECHCORP');
  const [regEmpCode, setRegEmpCode] = useState('TC-1002');
  const [regEmail, setRegEmail] = useState('priya.s@techcorp.in');
  const [regMobile, setRegMobile] = useState('9820011002');
  const [regOtp, setRegOtp] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpVerificationResult, setOtpVerificationResult] = useState<{
    otpVerified: boolean;
    phoneVerified: boolean;
    verifiedPhoneMasked: string;
    hrmsPhoneMatch: boolean;
    hrmsMatchStatus: 'MATCHED' | 'MISMATCH' | 'HRMS_MISSING';
    hrmsPhoneMasked?: string | null;
    strictHrmsMatchRequired: boolean;
    canCompleteRegistration: boolean;
    message: string;
  } | null>(null);
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [regConsents, setRegConsents] = useState({
    termsAndPrivacy: false,
    employerAndNbfcDataSharing: false,
    communicationAndOtp: false,
  });
  const allRegConsentsAccepted = Object.values(regConsents).every(Boolean);
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);

  const passwordChecks = {
    minLength: regPassword.length >= 8,
    uppercase: /[A-Z]/.test(regPassword),
    lowercase: /[a-z]/.test(regPassword),
    number: /\d/.test(regPassword),
    special: /[^A-Za-z0-9\s]/.test(regPassword),
  };
  const isRegPasswordStrong = Object.values(passwordChecks).every(Boolean);
  const doRegPasswordsMatch =
    regConfirmPassword.length > 0 && regPassword === regConfirmPassword;
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const hasReasonParam = params.get('reason') === 'session_expired';
    const hasExpiredNotice = consumeSessionExpiredNotice();

    if (hasReasonParam || hasExpiredNotice) {
      setSessionExpiredMsg(
        'Your session expired after 5 minutes of inactivity. Please sign in again.',
      );
    }

    if (hasReasonParam) {
      window.history.replaceState(window.history.state, '', '/login');
    }
  }, []);

  // Demo accounts for instant 1-click test login
  const demoAccounts = [
    {
      role: 'DADA_ADMIN',
      label: 'Dada Admin (LSP Console)',
      email: 'admin@dadaadvisory.com',
      badge: 'Admin Console',
      badgeColor: 'bg-purple-100 text-purple-800',
      dest: '/admin/dashboard',
    },
    {
      role: 'NBFC_UNDERWRITER',
      label: 'InCred Finance (Credit Underwriter)',
      email: 'underwriter@incred.com',
      badge: 'Lender Underwriter',
      badgeColor: 'bg-amber-100 text-amber-900 border border-amber-300',
      dest: '/admin/nbfc-partners',
    },
    {
      role: 'NBFC_OPERATIONS',
      label: 'InCred Finance (Escrow Operations)',
      email: 'escrow@incred.com',
      badge: 'Lender Disbursal',
      badgeColor: 'bg-emerald-100 text-emerald-900 border border-emerald-300',
      dest: '/admin/nbfc-partners',
    },
    {
      role: 'NBFC_ADMIN',
      label: 'InCred Finance (Nodal Officer)',
      email: 'nodal@incred.com',
      badge: 'Lender Compliance',
      badgeColor: 'bg-blue-100 text-blue-900 border border-blue-300',
      dest: '/admin/nbfc-partners',
    },
    {
      role: 'HR_ADMIN',
      label: 'Rohini Sen (HR Head)',
      email: 'hr.admin@techcorp.in',
      badge: 'HR Portal',
      badgeColor: 'bg-sky-100 text-sky-800',
      dest: '/hr/dashboard',
    },
    {
      role: 'EMPLOYEE',
      label: 'Rajesh Kumar (Lead Eng)',
      email: 'rajesh.k@techcorp.in',
      badge: 'Employee Desk',
      badgeColor: 'bg-emerald-100 text-emerald-800',
      dest: '/employee/dashboard',
    },
  ];

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    setSessionExpiredMsg(null);

    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      setAuthToken(res.accessToken);
      localStorage.setItem('dada_user_profile', JSON.stringify(res.user));
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('dada_post_reg_onboarding');
      }
      if (res.user.role.startsWith('DADA_')) {
        router.push('/admin/dashboard');
      } else if (res.user.role === 'NBFC_PARTNER' || res.user.role.startsWith('NBFC_')) {
        router.push('/admin/nbfc-partners');
      } else if (res.user.role.startsWith('HR_')) {
        router.push('/hr/dashboard');
      } else {
        router.push('/employee/dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleInitiateRegistration = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    setSessionExpiredMsg(null);
    setOtpVerificationResult(null);

    try {
      const cleanedMobile = regMobile.replace(/[^0-9]/g, '');
      if (cleanedMobile.length !== 10 || !/^[6-9]/.test(cleanedMobile)) {
        throw new Error('Please enter a valid 10-digit Indian WhatsApp mobile number.');
      }

      const res = await apiRequest('/auth/initiate-registration', {
        method: 'POST',
        body: JSON.stringify({
          organizationCode: regOrgCode,
          employeeCode: regEmpCode,
          officialEmail: regEmail,
          mobileNumber: cleanedMobile,
        }),
      });
      setRegStep('VERIFY_OTP');
      if (res.maskedPhone) setMaskedPhone(res.maskedPhone);
      if (res.maskedEmail) setMaskedEmail(res.maskedEmail);
      setDemoOtpHint(res.demoOtpHint || null);
      setResendCooldown(60);
      setSuccessMsg(res.message);
    } catch (err: any) {
      setError(err.message || 'Verification initiation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpMatch = async () => {
    setError(null);
    setSuccessMsg(null);
    if (!regOtp.trim() || regOtp.trim().length < 6) {
      setError('Please enter the 6-digit verification code sent to your WhatsApp.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const cleanedMobile = regMobile.replace(/[^0-9]/g, '');
      const res = await apiRequest('/auth/verify-registration-otp', {
        method: 'POST',
        body: JSON.stringify({
          organizationCode: regOrgCode,
          employeeCode: regEmpCode,
          officialEmail: regEmail,
          mobileNumber: cleanedMobile,
          otp: regOtp.trim(),
        }),
      });
      setOtpVerificationResult(res);
      if (res.hrmsMatchStatus === 'MISMATCH' && res.strictHrmsMatchRequired) {
        setError(res.message);
      } else {
        setSuccessMsg(res.message);
      }
    } catch (err: any) {
      setOtpVerificationResult(null);
      setError(err.message || 'OTP verification failed');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleVerifyRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (
      otpVerificationResult?.hrmsMatchStatus === 'MISMATCH' &&
      otpVerificationResult?.strictHrmsMatchRequired
    ) {
      setError(otpVerificationResult.message);
      return;
    }

    if (!isRegPasswordStrong) {
      setError(
        'Password must be at least 8 characters and include an uppercase letter, lowercase letter, number, and special character.',
      );
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setError('Passwords do not match. Please confirm your password and try again.');
      return;
    }

    if (!allRegConsentsAccepted) {
      setError('Please accept all three consent declarations before completing registration.');
      return;
    }

    setLoading(true);

    try {
      const cleanedMobile = regMobile.replace(/[^0-9]/g, '');
      const res = await apiRequest('/auth/register-employee', {
        method: 'POST',
        body: JSON.stringify({
          organizationCode: regOrgCode,
          employeeCode: regEmpCode,
          officialEmail: regEmail,
          mobileNumber: cleanedMobile,
          otp: regOtp.trim(),
          password: regPassword,
          confirmPassword: regConfirmPassword,
          consentTermsAccepted: regConsents.termsAndPrivacy,
          consentDataSharingAccepted: regConsents.employerAndNbfcDataSharing,
          consentCommunicationAccepted: regConsents.communicationAndOtp,
        }),
      });

      setAuthToken(res.accessToken);
      localStorage.setItem('dada_user_profile', JSON.stringify(res.user));
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('dada_post_reg_onboarding', '1');
        window.dispatchEvent(new Event('dada-onboarding-changed'));
      }
      setSuccessMsg('Account activated! Redirecting to your HR Salary Deduction Undertaking...');
      setTimeout(() => {
        router.push('/employee/undertaking?onboarding=1');
      }, 1000);
    } catch (err: any) {
      setError(err.message || 'OTP verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (account: (typeof demoAccounts)[0]) => {
    setEmail(account.email);
    setPassword('DadaDemo@2026');
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    setSessionExpiredMsg(null);

    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: account.email, password: 'DadaDemo@2026' }),
      });

      setAuthToken(res.accessToken);
      localStorage.setItem('dada_user_profile', JSON.stringify(res.user));
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('dada_post_reg_onboarding');
      }
      router.push(account.dest);
    } catch (err: any) {
      setError(err.message || 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full space-y-6 bg-white p-8 rounded-2xl border border-slate-200 shadow-xl">
        <div className="text-center space-y-2">
          <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-amber-500 shadow-lg mx-auto bg-amber-50">
            <Image
              src="/logo-square.png"
              alt="Dada Advisory Services LLP Logo"
              width={64}
              height={64}
              className="object-cover w-full h-full"
              priority
            />
          </div>
          <h2 className="text-2xl font-extrabold text-dada-950 tracking-tight">
            Portal Authentication
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            <span className="text-amber-700 font-bold">MintBridge</span> • A Digital Lending Platform by Dada Advisory Services LLP
          </p>
        </div>

        {/* Tab Toggle: Sign In vs Register Employee */}
        <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setAuthMode('LOGIN');
              setError(null);
              setSessionExpiredMsg(null);
              setRegConsents({
                termsAndPrivacy: false,
                employerAndNbfcDataSharing: false,
                communicationAndOtp: false,
              });
            }}
            className={`flex-1 py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${authMode === 'LOGIN' ? 'bg-white text-dada-950 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('REGISTER');
              setError(null);
              setSessionExpiredMsg(null);
            }}
            className={`flex-1 py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${authMode === 'REGISTER' ? 'bg-white text-dada-950 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Employee Registration</span>
          </button>
        </div>

        {sessionExpiredMsg && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{sessionExpiredMsg}</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <Shield className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {authMode === 'LOGIN' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full pl-9 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-lg text-sm transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? <span>Signing In...</span> : <span>Sign In to Portal</span>}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : regStep === 'IDENTIFY' ? (
          <form onSubmit={handleInitiateRegistration} className="space-y-3">
            <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs">
              <div className="font-bold flex items-center justify-between">
                <span>Step 1: Corporate Identity Verification</span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                  <MessageCircle className="w-3 h-3" />
                  WhatsApp OTP
                </span>
              </div>
              <div className="text-[11px] text-blue-700 mt-1">
                Enter your employer details and WhatsApp mobile number. We will send a 6-digit OTP via WhatsApp (Gupshup) and email, store your verified number, and match it against your Knit HRMS record.
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Organization Code
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={regOrgCode}
                  onChange={(e) => setRegOrgCode(e.target.value.toUpperCase())}
                  placeholder="e.g. TECHCORP"
                  className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-300 text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Corporate Employee ID
              </label>
              <input
                type="text"
                required
                value={regEmpCode}
                onChange={(e) => setRegEmpCode(e.target.value.toUpperCase())}
                placeholder="e.g. TC-1002"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Official Corporate Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="e.g. priya.s@techcorp.in"
                  className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                WhatsApp Mobile Number (Matched with Knit HRMS)
              </label>
              <div className="flex rounded-lg border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500">
                <span className="px-3 py-2 bg-slate-100 text-slate-600 text-xs font-mono font-bold border-r border-slate-300 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  +91
                </span>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={10}
                  value={regMobile}
                  onChange={(e) => setRegMobile(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
                  placeholder="9820011002"
                  className="w-full px-3 py-2 text-xs font-mono focus:outline-none"
                />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                We will verify this number via Gupshup WhatsApp OTP and match it with the phone number synced from your employer&apos;s Knit HRMS.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-lg text-xs transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? <span>Verifying Roster &amp; Sending WhatsApp OTP...</span> : <span>Send WhatsApp OTP</span>}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyRegistration} className="space-y-3">
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs space-y-1.5">
              <div className="font-bold flex items-center justify-between">
                <span>Step 2: Verify WhatsApp OTP &amp; Set Password</span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">Gupshup WA</span>
              </div>
              <div className="text-[11px] text-emerald-800">
                Verification code dispatched to:
                {maskedPhone && (
                  <div className="font-semibold text-emerald-900 flex items-center gap-1 mt-0.5">
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    <span>WhatsApp: {maskedPhone}</span>
                  </div>
                )}
                {maskedEmail && <div className="font-semibold text-emerald-900">Email: {maskedEmail}</div>}
                {!maskedPhone && !maskedEmail && <div className="font-semibold text-emerald-900">Your WhatsApp number &amp; corporate email</div>}
              </div>
              {demoOtpHint && (
                <div className="pt-1.5 text-[11px] text-emerald-700 border-t border-emerald-200/60">
                  Sandbox mode: You can also use demo code <strong className="text-emerald-950 font-mono font-bold bg-emerald-200/70 px-1 py-0.5 rounded">{demoOtpHint}</strong>.
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                6-Digit WhatsApp OTP
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={regOtp}
                  onChange={(e) => {
                    setRegOtp(e.target.value.replace(/[^0-9]/g, '').slice(0, 6));
                    if (otpVerificationResult) setOtpVerificationResult(null);
                  }}
                  placeholder={demoOtpHint ? `Enter 6-digit OTP or ${demoOtpHint}` : 'Enter 6-digit WhatsApp OTP'}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono text-center tracking-widest font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleVerifyOtpMatch}
                  disabled={verifyingOtp || regOtp.trim().length < 6}
                  className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold shrink-0 disabled:opacity-50 transition-all"
                >
                  {verifyingOtp ? 'Checking...' : otpVerificationResult?.phoneVerified ? 'Re-verify' : 'Verify OTP'}
                </button>
              </div>

              {otpVerificationResult && (
                <div
                  className={`mt-2 p-2.5 rounded-lg border text-[11px] space-y-1 ${
                    otpVerificationResult.hrmsMatchStatus === 'MATCHED'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : otpVerificationResult.hrmsMatchStatus === 'HRMS_MISSING'
                      ? 'bg-sky-50 border-sky-200 text-sky-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    {otpVerificationResult.hrmsMatchStatus === 'MISMATCH' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    )}
                    <span>
                      {otpVerificationResult.hrmsMatchStatus === 'MATCHED'
                        ? `Verified & Matched with Knit HRMS (${otpVerificationResult.verifiedPhoneMasked})`
                        : otpVerificationResult.hrmsMatchStatus === 'HRMS_MISSING'
                        ? `WhatsApp Verified & Stored (${otpVerificationResult.verifiedPhoneMasked})`
                        : `Knit HRMS Number Mismatch (${otpVerificationResult.verifiedPhoneMasked})`}
                    </span>
                  </div>
                  <div className="leading-snug opacity-90">{otpVerificationResult.message}</div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Create Account Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type={showRegPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Min 8 chars, A-Z, a-z, 0-9, !@#$"
                  className="w-full pl-9 pr-9 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPassword((prev) => !prev)}
                  aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[10px]">
                {[
                  { ok: passwordChecks.minLength, label: 'At least 8 characters' },
                  { ok: passwordChecks.uppercase, label: '1 uppercase letter (A-Z)' },
                  { ok: passwordChecks.lowercase, label: '1 lowercase letter (a-z)' },
                  { ok: passwordChecks.number, label: '1 number (0-9)' },
                  { ok: passwordChecks.special, label: '1 special character (!@#$)' },
                ].map((rule) => (
                  <div
                    key={rule.label}
                    className={`flex items-center gap-1 ${rule.ok ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                      }`}
                  >
                    {rule.ok ? (
                      <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                    ) : (
                      <X className="w-3 h-3 text-slate-400 shrink-0" />
                    )}
                    <span>{rule.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type={showRegConfirmPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className={`w-full pl-9 pr-9 py-2 rounded-lg border text-xs focus:outline-none focus:ring-2 ${regConfirmPassword.length === 0
                      ? 'border-slate-300 focus:ring-emerald-500'
                      : doRegPasswordsMatch
                        ? 'border-emerald-400 focus:ring-emerald-500'
                        : 'border-rose-400 focus:ring-rose-500'
                    }`}
                />
                <button
                  type="button"
                  onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                  aria-label={showRegConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showRegConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {regConfirmPassword.length > 0 && (
                <div
                  className={`mt-1 text-[10px] font-semibold flex items-center gap-1 ${doRegPasswordsMatch ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                >
                  {doRegPasswordsMatch ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span>Passwords match</span>
                    </>
                  ) : (
                    <>
                      <X className="w-3 h-3 text-rose-500" />
                      <span>Passwords do not match</span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                Mandatory Declarations &amp; Consents
              </div>
              {REGISTRATION_CONSENTS.map((item) => (
                <label
                  key={item.id}
                  className="flex items-start gap-2.5 cursor-pointer text-[11px] leading-relaxed text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={regConsents[item.id]}
                    onChange={(e) =>
                      setRegConsents((prev) => ({
                        ...prev,
                        [item.id]: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 shrink-0"
                  />
                  <span>
                    <strong className="text-slate-900">{item.title}:</strong> {item.text}
                    {item.privacyLinkLabel && (
                      <>
                        {' '}
                        <Link
                          href="/privacy"
                          target="_blank"
                          className="text-emerald-700 font-semibold underline hover:text-emerald-800"
                        >
                          {item.privacyLinkLabel}
                        </Link>
                      </>
                    )}
                  </span>
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={
                loading ||
                !allRegConsentsAccepted ||
                Boolean(
                  otpVerificationResult?.hrmsMatchStatus === 'MISMATCH' &&
                    otpVerificationResult?.strictHrmsMatchRequired,
                )
              }
              className="w-full mt-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? <span>Activating Account...</span> : <span>Verify OTP &amp; Complete Registration</span>}
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setRegStep('IDENTIFY');
                  setOtpVerificationResult(null);
                }}
                className="text-[11px] text-slate-500 hover:text-slate-700 font-semibold"
              >
                ← Change details
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0 || loading}
                onClick={() => handleInitiateRegistration()}
                className="text-[11px] text-emerald-700 hover:text-emerald-800 font-bold disabled:text-slate-400 disabled:cursor-not-allowed"
              >
                {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}

        {/* 1-Click Interactive Demo Role Switcher */}
        <div className="border-t border-slate-200 pt-5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            <span>1-Click Test Personas</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {demoAccounts.map((acc, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleQuickLogin(acc)}
                className="text-left p-2 rounded-lg border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 transition-all flex flex-col justify-between"
              >
                <div className="font-semibold text-slate-800 text-[11px] truncate">{acc.label}</div>
                <div className="flex items-center justify-between mt-1">
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${acc.badgeColor}`}>
                    {acc.badge}
                  </span>
                  <span className="text-[10px] text-slate-400">Login →</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Support Helpdesk Notice */}
        <div className="pt-3 border-t border-slate-100 text-center text-[11px] text-slate-500 space-y-1">
          <div><span className="text-amber-700 font-bold">MintBridge</span> • A Digital Lending Platform by Dada Advisory Services LLP</div>
          <div>
            Need help? Contact Employee Helpdesk:{' '}
            <a
              href="mailto:support@dadaadvisoryservices.com"
              className="font-semibold text-emerald-700 hover:underline"
            >
              support@dadaadvisoryservices.com
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
