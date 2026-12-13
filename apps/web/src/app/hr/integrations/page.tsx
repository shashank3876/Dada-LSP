'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  Link2,
  Loader2,
  Webhook,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';

const KnitAuthElement = 'knit-auth' as any;

const SUPPORTED_INDIAN_HRMS = [
  { code: 'KEKA', label: 'Keka HR' },
  { code: 'DARWINBOX', label: 'Darwinbox' },
  { code: 'GREYTHR', label: 'greytHR' },
  { code: 'HRONE', label: 'HROne' },
  { code: 'ZOHO_PEOPLE', label: 'Zoho People' },
  { code: 'RAZORPAYX_PAYROLL', label: 'RazorpayX Payroll' },
  { code: 'SAP_SUCCESSFACTORS', label: 'SAP SuccessFactors' },
  { code: 'WORKDAY', label: 'Workday' },
];

export default function HrIntegrationsPage() {
  const knitRef = useRef<HTMLElement | null>(null);
  const [integration, setIntegration] = useState<any>(null);
  const [authSession, setAuthSession] = useState<{ token: string; mode: 'live' | 'sandbox' } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [sandboxApp, setSandboxApp] = useState('KEKA');
  const [syncResult, setSyncResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await apiRequest('/hrms/status');
      setIntegration(res);
    } catch (e: any) {
      setError(e.message || 'Unable to load HRMS integration status');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshKnitSession = useCallback(async () => {
    try {
      const session = await apiRequest<{ token: string; mode: 'live' | 'sandbox' }>(
        '/hrms/knit/auth-session',
        { method: 'POST' },
      );
      setAuthSession(session);
      if (knitRef.current && session?.token) {
        knitRef.current.setAttribute('authsessiontoken', session.token);
      }
      return session;
    } catch (e: any) {
      console.error('Failed to initialize Knit auth session:', e);
      return null;
    }
  }, []);

  // Load Knit Embedded Auth web component script once on mount
  useEffect(() => {
    loadStatus();
    refreshKnitSession();

    const scriptId = 'knit-ui-comp-script';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.type = 'module';
      script.src = 'https://af1.getknit.dev/knit-ui-comp.js';
      document.head.appendChild(script);
    }
  }, [loadStatus, refreshKnitSession]);

  // Attach Knit <knit-auth> lifecycle listeners (onFinish, onNewSession)
  useEffect(() => {
    const el = knitRef.current;
    if (!el) return;

    if (authSession?.token) {
      el.setAttribute('authsessiontoken', authSession.token);
    }

    const handleFinish = async (event: Event) => {
      event.preventDefault();
      const detail = (event as CustomEvent)?.detail || {};
      const integrationDetails = detail.integrationDetails || detail;
      const integrationId =
        integrationDetails?.integrationId ||
        integrationDetails?.id ||
        detail?.integrationId;
      const appName =
        integrationDetails?.appName ||
        integrationDetails?.appId ||
        integrationDetails?.name ||
        'KNIT_HRIS';

      if (!integrationId) {
        setError('Knit authentication finished without returning an integration ID.');
        return;
      }

      setConnecting(true);
      setError(null);
      setSyncResult(null);
      try {
        const res = await apiRequest('/hrms/knit/connect', {
          method: 'POST',
          body: JSON.stringify({ integrationId, appName, category: 'HRIS' }),
        });
        setSyncResult(res);
        await loadStatus();
      } catch (err: any) {
        setError(err.message || 'Failed to save Knit HRMS connection.');
      } finally {
        setConnecting(false);
      }
    };

    const handleNewSession = async (event: Event) => {
      event.preventDefault();
      await refreshKnitSession();
    };

    el.addEventListener('onFinish', handleFinish);
    el.addEventListener('onNewSession', handleNewSession);

    return () => {
      el.removeEventListener('onFinish', handleFinish);
      el.removeEventListener('onNewSession', handleNewSession);
    };
  }, [authSession, loadStatus, refreshKnitSession]);

  const handleSandboxConnect = async () => {
    setConnecting(true);
    setError(null);
    setSyncResult(null);
    try {
      const mockIntegrationId = `knit_sbx_${sandboxApp.toLowerCase()}_${Date.now().toString().slice(-6)}`;
      const res = await apiRequest('/hrms/knit/connect', {
        method: 'POST',
        body: JSON.stringify({
          integrationId: mockIntegrationId,
          appName: sandboxApp,
          category: 'HRIS',
        }),
      });
      setSyncResult(res);
      await loadStatus();
    } catch (err: any) {
      setError(err.message || 'Sandbox Knit connection failed.');
    } finally {
      setConnecting(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    setError(null);

    try {
      const res = await apiRequest('/hrms/sync', { method: 'POST' });
      setSyncResult(res);
      await loadStatus();
    } catch (err: any) {
      setError(err.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm font-semibold text-slate-500">
        Checking Knit HRMS connector status...
      </div>
    );
  }

  const isLive = integration?.environment === 'KNIT_LIVE';

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-dada-950">HRMS &amp; Payroll Integrations</h1>
          <p className="text-xs text-slate-500">
            Powered by <strong>Knit Unified HRIS SDK</strong> — connect Keka, Darwinbox, greytHR, HROne, Zoho People &amp; more.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border self-start ${
            isLive
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{isLive ? 'KNIT LIVE MODE' : 'KNIT SANDBOX MODE'}</span>
        </span>
      </div>

      {!isLive && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <span className="font-bold">Knit Sandbox Mode Active:</span>
            <p className="mt-0.5 text-amber-800">
              Set <code className="font-mono bg-amber-100 px-1 rounded">KNIT_MODE=live</code> and{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">KNIT_API_KEY</code> in your API environment to
              launch Knit&apos;s live OAuth modal for corporate HRMS accounts.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {syncResult && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{syncResult.message}</span>
        </div>
      )}

      {/* Primary Knit Connector Card */}
      <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center font-extrabold text-lg">
              K
            </div>
            <div>
              <h3 className="font-bold text-base text-dada-950">
                {integration?.provider || 'KNIT_UNIFIED'} via Knit SDK
              </h3>
              <p className="text-xs text-slate-500">
                Integration ID:{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {integration?.knitIntegrationId || 'Not connected yet'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full font-bold text-xs flex items-center gap-1.5 ${
                integration?.isConnected
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 ${
                  integration?.isConnected ? 'text-emerald-600' : 'text-slate-400'
                }`}
              />
              <span>{integration?.lastSyncStatus || integration?.status || 'NOT_CONNECTED'}</span>
            </span>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="text-slate-500">Last Verified Sync</span>
            <div className="font-mono font-bold text-slate-800">
              {integration?.lastSyncAt
                ? new Date(integration.lastSyncAt).toLocaleString('en-IN')
                : 'Pending initial sync'}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="text-slate-500">Synced Data Models</span>
            <div className="font-bold text-slate-800">Roster • Salary • Attendance • Exits</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="text-slate-500">Sync Delivery</span>
            <div className="font-bold text-emerald-600">
              {isLive ? 'Real-Time Knit Webhooks' : 'Sandbox Delta Sync'}
            </div>
          </div>
        </div>

        {/* Connect via Knit Embedded Auth OR Sandbox Picker */}
        <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-dada-950">Connect Corporate HRMS via Knit</div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Zero raw credentials stored by MintBridge — HR admins authenticate directly via Knit Embedded Auth.
              </p>
            </div>

            {isLive ? (
              <KnitAuthElement ref={knitRef} authsessiontoken={authSession?.token || ''}>
                <button
                  slot="trigger"
                  type="button"
                  disabled={connecting || !authSession?.token}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition-all shadow flex items-center gap-2 disabled:opacity-50"
                >
                  {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                  <span>{integration?.isConnected ? 'Reconnect HRMS via Knit' : 'Connect HRMS via Knit'}</span>
                </button>
              </KnitAuthElement>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sandboxApp}
                  onChange={(e) => setSandboxApp(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                >
                  {SUPPORTED_INDIAN_HRMS.map((app) => (
                    <option key={app.code} value={app.code}>
                      {app.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSandboxConnect}
                  disabled={connecting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow disabled:opacity-50"
                >
                  {connecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>Simulate Knit Connect</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {SUPPORTED_INDIAN_HRMS.map((app) => (
              <span
                key={app.code}
                className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-600"
              >
                {app.label}
              </span>
            ))}
          </div>
        </div>

        {/* Webhook Registration Info + Manual Sync */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
          <div className="text-[11px] text-slate-500 flex items-center gap-2">
            <Webhook className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              Knit Webhook URL:{' '}
              <code className="font-mono text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                /hrms/knit/webhook
              </code>
            </span>
          </div>

          <button
            onClick={handleSync}
            disabled={syncing}
            className="px-5 py-2.5 bg-dada-900 hover:bg-dada-800 text-white font-bold rounded-xl text-xs transition-all shadow flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Synchronizing with Knit...' : 'Trigger On-Demand Sync'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
