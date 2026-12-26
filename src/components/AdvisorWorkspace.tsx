'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  FileDown,
  Loader2,
  Save,
  Sparkles,
  Wand2,
  X,
  ExternalLink,
} from 'lucide-react';
import {
  DEFAULT_WORKLOAD_INPUT,
  SYSTEM_PARAMETERS,
  WORKLOAD_TEMPLATES,
  type IaaSVmSizeId,
} from '@/config/cloudwise.config';
import type { EstimateResponse, WorkloadInput } from '@/lib/types';
import { EstimateResults } from '@/components/EstimateResults';
import { exportEstimateToPdf } from '@/lib/pdf-export';
import { runCloudWiseEstimate } from '@/lib/engine';

interface Props {
  initialEstimate?: EstimateResponse;
}

export function AdvisorWorkspace({ initialEstimate }: Props) {
  const [form, setForm] = useState<Required<WorkloadInput>>({
    name: DEFAULT_WORKLOAD_INPUT.name,
    users: DEFAULT_WORKLOAD_INPUT.users,
    storageGb: DEFAULT_WORKLOAD_INPUT.storageGb,
    dataOutGb: DEFAULT_WORKLOAD_INPUT.dataOutGb,
    needsOsControl: DEFAULT_WORKLOAD_INPUT.needsOsControl,
    dataOnCampus: DEFAULT_WORKLOAD_INPUT.dataOnCampus,
    sharedCommunity: DEFAULT_WORKLOAD_INPUT.sharedCommunity,
    preferredVmSize: DEFAULT_WORKLOAD_INPUT.preferredVmSize,
    hourlyTraffic: [...DEFAULT_WORKLOAD_INPUT.hourlyTraffic],
  });

  const [trafficCsv, setTrafficCsv] = useState(DEFAULT_WORKLOAD_INPUT.hourlyTraffic.join(', '));
  const [estimate, setEstimate] = useState<EstimateResponse>(
    () => initialEstimate ?? runCloudWiseEstimate(DEFAULT_WORKLOAD_INPUT)
  );
  const [apiError, setApiError] = useState<string | null>(null);
  const [calculating, setCalculating] = useState(false);

  // Plain-English AI parser state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState<{ source: string; message: string } | null>(null);

  // Save scenario state
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedLink, setSavedLink] = useState<{ id: string; url: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // JSON preview modal
  const [showJson, setShowJson] = useState(false);

  const runEstimateApi = useCallback(async (payload: Required<WorkloadInput>) => {
    setCalculating(true);
    setApiError(null);
    try {
      const res = await fetch('/api/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiError(data.message || data.error || 'Invalid workload parameters.');
        return;
      }
      setEstimate(data as EstimateResponse);
    } catch {
      setApiError('Network error while calling POST /api/estimate.');
    } finally {
      setCalculating(false);
    }
  }, []);

  // Debounced live calculation whenever form changes
  useEffect(() => {
    const timer = setTimeout(() => {
      runEstimateApi(form);
    }, 280);
    return () => clearTimeout(timer);
  }, [form, runEstimateApi]);

  const applyTemplate = (templateId: string) => {
    const tpl = WORKLOAD_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const next: Required<WorkloadInput> = {
      name: tpl.name,
      users: tpl.users,
      storageGb: tpl.storageGb,
      dataOutGb: tpl.dataOutGb,
      needsOsControl: tpl.needsOsControl,
      dataOnCampus: tpl.dataOnCampus,
      sharedCommunity: tpl.sharedCommunity,
      preferredVmSize: tpl.preferredVmSize,
      hourlyTraffic: [...tpl.hourlyTraffic],
    };
    setForm(next);
    setTrafficCsv(next.hourlyTraffic.join(', '));
    setSavedLink(null);
    setSaveError(null);
  };

  const handleTrafficHourChange = (hour: number, value: string) => {
    const num = Math.max(0, Number(value) || 0);
    setForm((prev) => {
      const next = [...prev.hourlyTraffic];
      next[hour] = num;
      setTrafficCsv(next.join(', '));
      return { ...prev, hourlyTraffic: next };
    });
  };

  const handleTrafficCsvApply = (raw: string) => {
    setTrafficCsv(raw);
    const parts = raw
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map((p) => Number(p));
    if (parts.length === 24 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
      setForm((prev) => ({ ...prev, hourlyTraffic: parts }));
      setApiError(null);
    }
  };

  const handleAiParse = async () => {
    if (aiPrompt.trim().length < 10) {
      setAiNotice({
        source: 'error',
        message: 'Please enter at least 10 characters describing your workload.',
      });
      return;
    }
    setAiLoading(true);
    setAiNotice(null);
    try {
      const res = await fetch('/api/parse-workload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: aiPrompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiNotice({ source: 'error', message: data.message || 'Could not parse description.' });
        return;
      }
      setForm(data.workload);
      setTrafficCsv(data.workload.hourlyTraffic.join(', '));
      setAiNotice({
        source: data.source === 'huggingface' ? `AI (${data.model})` : 'Built-in Parser',
        message: data.explanation,
      });
      setSavedLink(null);
    } catch {
      setAiNotice({ source: 'error', message: 'Failed to reach /api/parse-workload.' });
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveScenario = async () => {
    setSaving(true);
    setSaveError(null);
    setSavedLink(null);
    try {
      const res = await fetch('/api/scenarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          name: form.name.trim() || 'Untitled Scenario',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.message || data.error || 'Could not save scenario.');
        return;
      }
      const shareUrl = `${window.location.origin}/scenario/${data.id}`;
      setSavedLink({ id: data.id, url: shareUrl });
    } catch {
      setSaveError('Network error while saving scenario.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopySaved = async () => {
    if (!savedLink) return;
    try {
      await navigator.clipboard.writeText(savedLink.url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      window.prompt('Copy shareable URL:', savedLink.url);
    }
  };

  const peakTraffic = Math.max(1, ...form.hourlyTraffic);

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      {/* Compact Hero Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
            <Sparkles className="h-3.5 w-3.5" />
            ABES Cloud Rate Card · Simulated Costs
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Cloud Service-Model &amp; Cost Advisor
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Enter your startup workload or pick a template to compare On-demand IaaS, Reserved IaaS, PaaS, SaaS, and On-premise across a 30-day month and 24-hour elastic traffic curve.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700">
            Util target: <strong>{Math.round(SYSTEM_PARAMETERS.targetUtilisation * 100)}%</strong>
          </span>
          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700">
            Min inst: <strong>{SYSTEM_PARAMETERS.minInstances}</strong>
          </span>
          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700">
            Scale delay: <strong>{SYSTEM_PARAMETERS.scaleUpDelayHours}h</strong>
          </span>
        </div>
      </div>

      {/* Main 2-column layout */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: Workload Input Panel */}
        <aside className="space-y-4 lg:col-span-4 lg:sticky lg:top-20">
          {/* Optional AI Bonus: Plain-English Quick Fill */}
          <div className="cw-card border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 to-white p-4">
            <div className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Describe in Plain English
              </h2>
              <span className="ml-auto rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                AI Bonus
              </span>
            </div>
            <textarea
              rows={2}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder='e.g. "College exam portal for 3,000 students peaking at 600 req/s, 200 GB storage, 1 TB data out, data must stay on campus."'
              className="cw-input mt-2.5 resize-none text-xs"
            />
            <button
              type="button"
              onClick={handleAiParse}
              disabled={aiLoading}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
              {aiLoading ? 'Parsing workload…' : 'Auto-Fill Form'}
            </button>
            {aiNotice && (
              <p
                className={`mt-2 rounded-lg px-2.5 py-1.5 text-[11px] leading-snug ${
                  aiNotice.source === 'error'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-white text-slate-600 border border-indigo-100'
                }`}
              >
                {aiNotice.source !== 'error' && (
                  <strong className="text-indigo-700">{aiNotice.source}: </strong>
                )}
                {aiNotice.message}
              </p>
            )}
          </div>

          {/* Workload Form */}
          <div className="cw-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Workload Inputs</h2>
              {calculating && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-600">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Updating…
                </span>
              )}
            </div>

            {/* Template Chips */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Quick Templates
              </label>
              <div className="flex flex-wrap gap-1.5">
                {WORKLOAD_TEMPLATES.map((tpl) => {
                  const selected = form.name === tpl.name;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl.id)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                        selected
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {tpl.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scenario Name */}
            <div>
              <label htmlFor="cw-name" className="mb-1 block text-xs font-medium text-slate-700">
                Scenario Name
              </label>
              <input
                id="cw-name"
                type="text"
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="cw-input"
                placeholder="e.g. ABES Food Delivery v2"
              />
            </div>

            {/* Numeric Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cw-users" className="mb-1 block text-xs font-medium text-slate-700">
                  Users (Monthly)
                </label>
                <input
                  id="cw-users"
                  type="number"
                  min={1}
                  value={form.users}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, users: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className="cw-input tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="cw-vmsize" className="mb-1 block text-xs font-medium text-slate-700">
                  IaaS VM Size
                </label>
                <select
                  id="cw-vmsize"
                  value={form.preferredVmSize}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      preferredVmSize: e.target.value as IaaSVmSizeId | 'auto',
                    }))
                  }
                  className="cw-input"
                >
                  <option value="auto">Auto (Cheapest)</option>
                  <option value="small">VM Small (₹4/hr)</option>
                  <option value="medium">VM Medium (₹8/hr)</option>
                  <option value="large">VM Large (₹16/hr)</option>
                </select>
              </div>
              <div>
                <label htmlFor="cw-storage" className="mb-1 block text-xs font-medium text-slate-700">
                  Storage (GB)
                </label>
                <input
                  id="cw-storage"
                  type="number"
                  min={0}
                  value={form.storageGb}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, storageGb: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="cw-input tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="cw-dataout" className="mb-1 block text-xs font-medium text-slate-700">
                  Data Out (GB/mo)
                </label>
                <input
                  id="cw-dataout"
                  type="number"
                  min={0}
                  value={form.dataOutGb}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, dataOutGb: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="cw-input tabular-nums"
                />
              </div>
            </div>

            {/* Constraint Toggles */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <ToggleRow
                label="OS-level control needed"
                hint="Root access, custom kernel or packages"
                checked={form.needsOsControl}
                onChange={(v) => setForm((p) => ({ ...p, needsOsControl: v }))}
              />
              <ToggleRow
                label="Data must stay on campus"
                hint="Triggers Private or Hybrid deployment"
                checked={form.dataOnCampus}
                onChange={(v) => setForm((p) => ({ ...p, dataOnCampus: v }))}
              />
              <ToggleRow
                label="Shared across partner colleges"
                hint="Optional: triggers Community cloud"
                checked={form.sharedCommunity}
                onChange={(v) => setForm((p) => ({ ...p, sharedCommunity: v }))}
              />
            </div>

            {/* Interactive 24-Hour Traffic Curve Editor */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  24-Hour Traffic Curve (req/s)
                </label>
                <span className="tabular-nums text-[11px] font-medium text-slate-500">
                  Peak {peakTraffic} req/s
                </span>
              </div>

              {/* Mini visual bars */}
              <div className="flex h-16 items-end gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-1.5">
                {form.hourlyTraffic.map((val, h) => {
                  const pct = Math.max(4, Math.round((val / peakTraffic) * 100));
                  return (
                    <div
                      key={h}
                      title={`${String(h).padStart(2, '0')}:00 — ${val} req/s`}
                      className="flex-1 rounded-t bg-brand-500/80 transition-all hover:bg-brand-700"
                      style={{ height: `${pct}%` }}
                    />
                  );
                })}
              </div>

              {/* Comma-separated quick edit */}
              <input
                type="text"
                value={trafficCsv}
                onChange={(e) => handleTrafficCsvApply(e.target.value)}
                aria-label="24 hourly traffic values separated by commas"
                className="cw-input mt-2 font-mono text-[11px]"
              />
              <p className="mt-1 text-[10px] text-slate-500">
                Paste 24 comma-separated req/s values (00:00 → 23:00), or edit hours individually below.
              </p>

              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium text-brand-700 hover:underline">
                  Edit individual hours (00:00–23:00)
                </summary>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {form.hourlyTraffic.map((val, h) => (
                    <div key={h} className="rounded border border-slate-200 bg-white px-1.5 py-1">
                      <div className="font-mono text-[10px] text-slate-500">
                        {String(h).padStart(2, '0')}:00
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={val}
                        onChange={(e) => handleTrafficHourChange(h, e.target.value)}
                        className="tabular-nums w-full border-0 p-0 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-0"
                      />
                    </div>
                  ))}
                </div>
              </details>
            </div>

            {apiError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{apiError}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={handleSaveScenario}
                disabled={saving}
                className="cw-btn-primary w-full"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? 'Saving to Neon Postgres…' : 'Save & Get Shareable URL'}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => exportEstimateToPdf(estimate, savedLink?.url)}
                  className="cw-btn-secondary text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Export PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowJson(true)}
                  className="cw-btn-secondary text-xs"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  View JSON
                </button>
              </div>

              {savedLink && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  <div className="font-semibold">Scenario saved! Shareable URL:</div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <Link
                      href={`/scenario/${savedLink.id}`}
                      className="truncate font-mono text-[11px] text-emerald-800 underline"
                    >
                      /scenario/{savedLink.id}
                    </Link>
                    <button
                      type="button"
                      onClick={handleCopySaved}
                      className="ml-auto inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                    >
                      {copiedLink ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedLink ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <Link
                    href={`/compare?a=${savedLink.id}`}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:underline"
                  >
                    Compare with another scenario <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              )}

              {saveError && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {saveError}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* RIGHT COLUMN: Live Results & Interactive Charts */}
        <div className="lg:col-span-8">
          <EstimateResults estimate={estimate} />
        </div>
      </div>

      {/* JSON API Inspector Modal */}
      {showJson && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  POST /api/estimate — JSON Response
                </h3>
                <p className="text-xs text-slate-500">
                  Exact payload returned by CloudWise&apos;s REST API
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowJson(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="overflow-auto bg-slate-950 p-5 text-[11px] leading-relaxed text-emerald-300">
              {JSON.stringify(estimate, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <div>
        <div className="text-xs font-semibold text-slate-800">{label}</div>
        <div className="text-[11px] text-slate-500">{hint}</div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
      />
    </label>
  );
}
