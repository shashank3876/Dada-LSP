'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  CheckCircle2,
  Lock,
  Camera,
  Building2,
  FileCheck2,
  Sparkles,
  AlertCircle,
  ExternalLink,
  ArrowRight,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';

const inFlightDigiLockerExchanges = new Map<string, Promise<any>>();

export default function KycPage() {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isOnboarding, setIsOnboarding] = useState(false);
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [consentChecked, setConsentChecked] = useState(true);
  const [pan, setPan] = useState('');
  const [bankMode, setBankMode] = useState<'IMPS_PENNY_DROP' | 'UPI_REVERSE_PENNY_DROP'>(
    'IMPS_PENNY_DROP',
  );
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiVpa, setUpiVpa] = useState('');

  const [aaSession, setAaSession] = useState<any>(null);
  const [breResult, setBreResult] = useState<any>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const refreshSession = async () => {
    try {
      const [sess, latestAa, me] = await Promise.all([
        apiRequest('/kyc/session'),
        apiRequest('/aa/sessions/latest').catch(() => null),
        apiRequest('/auth/me').catch(() => null),
      ]);
      setSession(sess);
      setAaSession(latestAa);
      if (typeof window !== 'undefined' && sess) {
        window.dispatchEvent(new Event('dada-kyc-updated'));
      }

      // Prefill bank account & UPI handle from HRMS-synced employee record
      const emp = me?.employee;
      if (emp) {
        const salaryBank =
          emp.bankAccounts?.find((b: any) => b.isSalaryAccount) || emp.bankAccounts?.[0];
        if (salaryBank?.accountNumber && !String(salaryBank.accountNumber).includes('XXXX')) {
          setAccountNumber((prev) => prev || salaryBank.accountNumber);
        }
        if (salaryBank?.ifscCode) {
          setIfscCode((prev) => prev || salaryBank.ifscCode);
        }
        if (emp.officialEmail) {
          const handle = String(emp.officialEmail).split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '');
          if (handle) {
            setUpiVpa((prev) => prev || `${handle}@okhdfcbank`);
          }
        }
      }
    } catch (e: any) {
      setBanner({ type: 'err', text: e.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function init() {
      let onboardingActive = false;
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const fromQuery = params.get('onboarding') === '1';
        const fromStorage = sessionStorage.getItem('dada_post_reg_onboarding') === '1';
        onboardingActive = fromQuery || fromStorage;
        if (fromQuery && !fromStorage) {
          sessionStorage.setItem('dada_post_reg_onboarding', '1');
          window.dispatchEvent(new Event('dada-onboarding-changed'));
        }
        setIsOnboarding(onboardingActive);

        const dlCode = params.get('code');
        const dlState = params.get('state');
        if (dlCode && dlState) {
          const exchangeKey = `${dlState}:${dlCode}`;
          try {
            setBusyStep('DIGILOCKER');
            let exchangePromise = inFlightDigiLockerExchanges.get(exchangeKey);
            if (!exchangePromise) {
              exchangePromise = apiRequest('/kyc/aadhaar/digilocker/callback', {
                method: 'POST',
                body: JSON.stringify({
                  code: dlCode,
                  state: dlState,
                  redirectUri: `${window.location.origin}/employee/kyc`,
                }),
              });
              inFlightDigiLockerExchanges.set(exchangeKey, exchangePromise);
            }
            const res = await exchangePromise;
            window.history.replaceState(
              {},
              '',
              onboardingActive ? '/employee/kyc?onboarding=1' : '/employee/kyc',
            );
            if (!cancelled) {
              setBanner({ type: 'ok', text: res.message });
            }
          } catch (err: any) {
            inFlightDigiLockerExchanges.delete(exchangeKey);
            if (!cancelled) {
              setBanner({ type: 'err', text: err.message });
            }
          } finally {
            if (!cancelled) {
              setBusyStep(null);
            }
          }
        }
      }
      if (!cancelled) {
        await refreshSession();
      }
    }
    init();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleConsent = async () => {
    setBusyStep('CONSENT');
    setBanner(null);
    try {
      const res = await apiRequest('/kyc/consent', {
        method: 'POST',
        body: JSON.stringify({ accepted: consentChecked }),
      });
      setBanner({ type: 'ok', text: res.message });
      await refreshSession();
    } catch (e: any) {
      setBanner({ type: 'err', text: e.message });
    } finally {
      setBusyStep(null);
    }
  };

  const handleVerifyPan = async () => {
    setBusyStep('PAN');
    setBanner(null);
    try {
      const res = await apiRequest('/kyc/pan/verify', {
        method: 'POST',
        body: JSON.stringify({ panNumber: pan }),
      });
      setBanner({ type: 'ok', text: res.message });
      await refreshSession();
    } catch (e: any) {
      setBanner({ type: 'err', text: e.message });
    } finally {
      setBusyStep(null);
    }
  };

  const handleDigiLocker = async () => {
    setBusyStep('DIGILOCKER');
    setBanner(null);
    try {
      const redirectUri =
        typeof window !== 'undefined'
          ? `${window.location.origin}/employee/kyc`
          : 'http://localhost:3000/employee/kyc';

      const initRes = await apiRequest('/kyc/aadhaar/digilocker/init', {
        method: 'POST',
        body: JSON.stringify({ redirectUri }),
      });

      if (initRes.isSandboxSimulated && initRes.sandboxSimulatedCode) {
        const cbRes = await apiRequest('/kyc/aadhaar/digilocker/callback', {
          method: 'POST',
          body: JSON.stringify({
            code: initRes.sandboxSimulatedCode,
            state: initRes.state,
            redirectUri,
          }),
        });
        setBanner({ type: 'ok', text: cbRes.message });
        await refreshSession();
      } else if (initRes.authorizationUrl) {
        window.location.href = initRes.authorizationUrl;
      }
    } catch (e: any) {
      setBanner({ type: 'err', text: e.message });
    } finally {
      setBusyStep(null);
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraActive(true);
      }
    } catch {
      setBanner({
        type: 'err',
        text: 'Camera permission unavailable; click "Verify Live Selfie" to run sandbox frame capture.',
      });
    }
  };

  const handleVerifySelfie = async () => {
    setBusyStep('SELFIE');
    setBanner(null);
    try {
      let frameB64 = '';
      if (cameraActive && videoRef.current) {
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = 360;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        frameB64 = canvas.toDataURL('image/jpeg', 0.85);
        const tracks = (videoRef.current.srcObject as MediaStream | null)?.getTracks() || [];
        tracks.forEach((t) => t.stop());
        setCameraActive(false);
      } else {
        frameB64 = btoa(`WEBRTC_LIVE_FRAME_${Date.now()}`);
      }

      const res = await apiRequest('/kyc/selfie/verify', {
        method: 'POST',
        body: JSON.stringify({ selfieBase64: frameB64 }),
      });
      setBanner({ type: 'ok', text: res.message });
      await refreshSession();
    } catch (e: any) {
      setBanner({ type: 'err', text: e.message });
    } finally {
      setBusyStep(null);
    }
  };

  const handleVerifyBank = async () => {
    setBusyStep('BANK');
    setBanner(null);
    try {
      const res = await apiRequest('/kyc/bank/verify', {
        method: 'POST',
        body: JSON.stringify({
          mode: bankMode,
          accountNumber: bankMode === 'IMPS_PENNY_DROP' ? accountNumber : undefined,
          ifscCode: bankMode === 'IMPS_PENNY_DROP' ? ifscCode : undefined,
          upiVpa: bankMode === 'UPI_REVERSE_PENNY_DROP' ? upiVpa : undefined,
        }),
      });
      setBanner({ type: 'ok', text: res.message });
      await refreshSession();
    } catch (e: any) {
      setBanner({ type: 'err', text: e.message });
    } finally {
      setBusyStep(null);
    }
  };

  const handleConnectAaAndEvaluateBre = async () => {
    setBusyStep('BRE');
    setBanner(null);
    try {
      const createdAa = await apiRequest('/aa/sessions/init', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const analyzedAa = await apiRequest(`/aa/sessions/${createdAa.id}/simulate-complete`, {
        method: 'POST',
        body: JSON.stringify({ detectedExternalEmisPaise: 0, chequeBounceCount6m: 0 }),
      });
      setAaSession(analyzedAa);

      const bre = await apiRequest('/bre/evaluate', {
        method: 'POST',
        body: JSON.stringify({ productType: 'PAYROLL_LOAN' }),
      });
      setBreResult(bre);
      setBanner({
        type: 'ok',
        text: `Account Aggregator cashflow analyzed & MintBridge In-House BRE completed: ${bre.outcome} (${bre.riskTier})`,
      });
    } catch (e: any) {
      setBanner({ type: 'err', text: e.message });
    } finally {
      setBusyStep(null);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm font-semibold text-slate-500">
        Checking statutory KYC & S3 Vault status...
      </div>
    );
  }

  const status = session?.status || 'CONSENT_PENDING';
  const kycCompleted = status === 'KYC_VERIFIED' || status === 'KYC_COMPLETED';

  const clearOnboardingAndGoToDashboard = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('dada_post_reg_onboarding');
      window.dispatchEvent(new Event('dada-onboarding-changed'));
      window.dispatchEvent(new Event('dada-kyc-updated'));
    }
    router.push('/employee/dashboard');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {isOnboarding && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Post-Registration Onboarding
              </div>
              <p className="text-xs text-slate-600">
                Complete Digital KYC now to apply for loans immediately, or skip for now and finish later from your portal.
              </p>
            </div>
            {!kycCompleted && (
              <button
                type="button"
                onClick={clearOnboardingAndGoToDashboard}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs shrink-0 transition-colors"
              >
                <span>Skip for now</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Step 1</div>
                <div className="text-xs font-bold text-emerald-950 truncate">Account Registered</div>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Step 2</div>
                <div className="text-xs font-bold text-emerald-950 truncate">HR Salary Deduction Undertaking</div>
              </div>
            </div>

            <div
              className={`flex items-center gap-3 p-3 rounded-xl border ${
                kycCompleted
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-amber-50 border-amber-300 ring-2 ring-amber-200/60'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                  kycCompleted ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                }`}
              >
                {kycCompleted ? <CheckCircle2 className="w-4 h-4" /> : '3'}
              </div>
              <div className="min-w-0">
                <div
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    kycCompleted ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  Step 3
                </div>
                <div
                  className={`text-xs font-bold truncate ${
                    kycCompleted ? 'text-emerald-950' : 'text-amber-950'
                  }`}
                >
                  Digital KYC Verification
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {kycCompleted && (
        <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-emerald-950">Digital KYC Verification Complete</h2>
              <p className="text-xs text-emerald-800 mt-0.5">
                All statutory checks are verified. You can now proceed to your dashboard and apply for EWA or a Salary-Linked Loan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={clearOnboardingAndGoToDashboard}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm shrink-0 transition-colors"
          >
            <span>{isOnboarding ? 'Finish Onboarding & Go to Dashboard' : 'Go to Dashboard'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h1 className="text-2xl font-extrabold text-dada-950">
              MINTBRIDGE — Direct Digital KYC & Encrypted Vault
            </h1>
          </div>
          <p className="text-xs text-slate-500">
            Zero raw Aadhaar storage. Verified via Direct NSDL PAN, MeitY DigiLocker OAuth 2.0, WebRTC Live Selfie & Salary Penny-Drop, sealed in AWS Mumbai SSE-KMS Vault.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Onboarding State
            </div>
            <div className="text-xs font-extrabold text-emerald-700">{status}</div>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-slate-100 text-[11px] font-mono text-slate-700 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-dada-900" />
            <span>{session?.vaultArtifactCount || 0} S3 KMS Artifacts</span>
          </div>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
        <div className="space-y-0.5">
          <strong className="font-bold">Direct India Stack Rail Notice:</strong>
          <p className="text-amber-800 text-[11px]">
            Encrypted KYC artifacts are sealed live in AWS Mumbai (`ap-south-1`) S3 + KMS. Upstream TSP calls run in sandbox simulation until `KYC_PROVIDER_MODE=live` is enabled with institutional Setu / Karza credentials.
          </p>
        </div>
      </div>

      {banner && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center gap-2 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {banner.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Step 0: Explicit DPDP & RBI Consent */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <label className="flex items-start gap-3 text-xs text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => setConsentChecked(e.target.checked)}
            className="mt-0.5 rounded border-slate-300"
          />
          <span>
            <strong>Step 0 — Purpose-Bound DPDP & RBI Digital Lending Consent:</strong> I authorize MINTBRIDGE (A product of Dada Advisory Services LLP) & its RBI-regulated Lending partners to verify my PAN, fetch signed e-Aadhaar via MeitY DigiLocker, perform liveness & salary bank verification, and evaluate credit eligibility.
          </span>
        </label>
        <button
          onClick={handleConsent}
          disabled={busyStep === 'CONSENT'}
          className="shrink-0 px-4 py-2 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-lg text-xs"
        >
          {busyStep === 'CONSENT' ? 'Recording...' : 'Record Consent'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Step 1: Direct NSDL PAN + Blind Index */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-dada-900" />
              <h3 className="font-bold text-sm text-dada-950">1. NSDL PAN & HRMS Name Match</h3>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
              Match: {session?.panNameMatchScore || 0}%
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Validates active PAN, Aadhaar seeding status, HMAC-SHA256 deduplication, and HRMS roster name similarity.
          </p>
          <input
            type="text"
            maxLength={10}
            value={pan}
            onChange={(e) => setPan(e.target.value.toUpperCase())}
            placeholder="ABCDE1234F"
            className="w-full p-2.5 rounded-lg border border-slate-300 text-xs font-mono uppercase"
          />
          <button
            onClick={handleVerifyPan}
            disabled={busyStep === 'PAN'}
            className="w-full py-2.5 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-lg text-xs"
          >
            {busyStep === 'PAN' ? 'Verifying & Sealing to S3 KMS...' : 'Verify PAN & Seal in S3 Vault'}
          </button>
        </div>

        {/* Step 2: MeitY DigiLocker OAuth 2.0 */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h3 className="font-bold text-sm text-dada-950">2. MeitY DigiLocker e-Aadhaar</h3>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
              Match: {session?.aadhaarNameMatchScore || 0}%
            </span>
          </div>
          <p className="text-xs text-slate-500">
            OAuth 2.0 PKCE flow. Authenticate directly on DigiLocker — MintBridge never collects raw 12-digit Aadhaar.
          </p>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center justify-between">
            <span>Masked Aadhaar:</span>
            <span className="font-mono font-bold text-slate-900">
              {session?.kycRecords?.find((k: any) => k.documentType === 'AADHAAR')?.documentNumber ||
                'Not verified yet'}
            </span>
          </div>
          <button
            onClick={handleDigiLocker}
            disabled={busyStep === 'DIGILOCKER'}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>
              {busyStep === 'DIGILOCKER'
                ? 'Verifying Signed UIDAI XML...'
                : 'Verify Aadhaar with DigiLocker'}
            </span>
          </button>
        </div>

        {/* Step 3: Live WebRTC Selfie Liveness + Face Match */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-dada-900" />
              <h3 className="font-bold text-sm text-dada-950">3. Live Selfie Liveness & Face Match</h3>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
              Face: {session?.faceMatchScore || 0}% | Live: {session?.livenessScore || 0}%
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Passive anti-spoof liveness & biometric similarity match against your S3 KMS vaulted DigiLocker photo.
          </p>
          {cameraActive && (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-36 object-cover rounded-lg bg-black"
            />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={startCamera}
              className="flex-1 py-2.5 border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-lg text-xs"
            >
              Open Camera
            </button>
            <button
              type="button"
              onClick={handleVerifySelfie}
              disabled={busyStep === 'SELFIE'}
              className="flex-1 py-2.5 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-lg text-xs"
            >
              {busyStep === 'SELFIE' ? 'Matching Biometrics...' : 'Verify Live Selfie'}
            </button>
          </div>
        </div>

        {/* Step 4: Salary Bank Penny Drop / UPI Reverse Penny Drop */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-dada-900" />
              <h3 className="font-bold text-sm text-dada-950">4. Salary Bank Verification</h3>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
              Match: {session?.bankNameMatchScore || 0}%
            </span>
          </div>
          <div className="flex gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setBankMode('IMPS_PENNY_DROP')}
              className={`flex-1 py-1.5 rounded-lg font-semibold border ${
                bankMode === 'IMPS_PENNY_DROP'
                  ? 'bg-dada-900 text-white border-dada-900'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              IMPS ₹1 Penny Drop
            </button>
            <button
              type="button"
              onClick={() => setBankMode('UPI_REVERSE_PENNY_DROP')}
              className={`flex-1 py-1.5 rounded-lg font-semibold border ${
                bankMode === 'UPI_REVERSE_PENNY_DROP'
                  ? 'bg-dada-900 text-white border-dada-900'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              UPI Reverse Penny Drop
            </button>
          </div>

          {bankMode === 'IMPS_PENNY_DROP' ? (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Account Number"
                className="p-2 rounded-lg border border-slate-300 text-xs font-mono"
              />
              <input
                type="text"
                value={ifscCode}
                onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                placeholder="HDFC0000123"
                className="p-2 rounded-lg border border-slate-300 text-xs font-mono uppercase"
              />
            </div>
          ) : (
            <input
              type="text"
              value={upiVpa}
              onChange={(e) => setUpiVpa(e.target.value)}
              placeholder="name@okhdfcbank"
              className="w-full p-2 rounded-lg border border-slate-300 text-xs font-mono"
            />
          )}

          <button
            onClick={handleVerifyBank}
            disabled={busyStep === 'BANK'}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
          >
            {busyStep === 'BANK' ? 'Running Bank Verification...' : 'Verify & Lock Salary Account'}
          </button>
        </div>
      </div>

      {/* Step 5: RBI Account Aggregator + In-House 4-Stage BRE Evaluation */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-sm text-dada-950">
                5. RBI Account Aggregator (Cashflow) & MintBridge In-House BRE
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              For Corporate Payroll Loans: Pulls 6-month FIP deposit summary via Setu AA / Finvu and runs the 4-stage In-House BRE.
            </p>
          </div>
          <button
            onClick={handleConnectAaAndEvaluateBre}
            disabled={busyStep === 'BRE'}
            className="px-4 py-2.5 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-lg text-xs shrink-0"
          >
            {busyStep === 'BRE' ? 'Analyzing AA & Running BRE...' : 'Link AA & Run In-House BRE'}
          </button>
        </div>

        {aaSession && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-400">AA Status</div>
              <div className="font-bold text-slate-900">{aaSession.status}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-400">Avg Monthly Salary</div>
              <div className="font-bold text-slate-900">
                ₹{((aaSession.avgMonthlySalaryPaise || 0) / 100).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-400">External EMIs</div>
              <div className="font-bold text-slate-900">
                ₹{((aaSession.detectedExternalEmisPaise || 0) / 100).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-400">6m NACH Bounces</div>
              <div className="font-bold text-slate-900">{aaSession.chequeBounceCount6m ?? 0}</div>
            </div>
          </div>
        )}

        {breResult && (
          <div className="p-4 rounded-xl bg-slate-900 text-slate-100 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                BRE Outcome: <span className="text-emerald-400">{breResult.outcome}</span> (
                {breResult.riskTier})
              </span>
              <span>
                Sanction Cap:{' '}
                <strong>
                  ₹{((breResult.maxEligibleAmountPaise || 0) / 100).toLocaleString('en-IN')}
                </strong>{' '}
                @ {breResult.assignedInterestRatePercent}% p.a. via{' '}
                <span className="font-mono text-amber-300">{breResult.recommendedNbfcCode}</span>
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px] text-slate-300">
              {breResult.rulesTrace?.map((rule: any) => (
                <div
                  key={rule.ruleCode}
                  className="flex items-center justify-between bg-slate-800/80 px-2.5 py-1.5 rounded"
                >
                  <span className="font-mono text-[10px]">{rule.ruleCode}</span>
                  <span
                    className={`font-bold ${
                      rule.outcome === 'PASS'
                        ? 'text-emerald-400'
                        : rule.outcome === 'REVIEW'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {rule.outcome} ({String(rule.actualValue)})
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {isOnboarding && !kycCompleted && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm text-xs">
          <span className="text-slate-600">
            Need to finish KYC later? You can skip this step now and access <strong>Digital KYC</strong> anytime from your Employee Portal.
          </span>
          <button
            type="button"
            onClick={clearOnboardingAndGoToDashboard}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold shrink-0 transition-colors"
          >
            <span>Skip for now — Complete Later in Digital KYC</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
