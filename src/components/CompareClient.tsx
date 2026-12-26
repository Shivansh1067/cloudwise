'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  AlertCircle,
  ExternalLink,
  GitCompareArrows,
  Loader2,
  Trash2,
} from 'lucide-react';
import type { SavedScenarioRecord } from '@/lib/types';
import { formatCompactInr, formatInr, formatShortDate } from '@/lib/format';

interface Props {
  initialA?: string;
  initialB?: string;
}

export function CompareClient({ initialA, initialB }: Props) {
  const [scenarios, setScenarios] = useState<SavedScenarioRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dbMissing, setDbMissing] = useState(false);
  const [idA, setIdA] = useState(initialA ?? '');
  const [idB, setIdB] = useState(initialB ?? '');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadScenarios = async () => {
    setLoading(true);
    setError(null);
    setDbMissing(false);
    try {
      const res = await fetch('/api/scenarios', { cache: 'no-store' });
      const data = await res.json();
      if (res.status === 503) {
        setDbMissing(true);
        setError(data.message || 'Database not configured.');
        setScenarios([]);
        return;
      }
      if (!res.ok) {
        setError(data.message || 'Failed to load scenarios.');
        return;
      }
      const list: SavedScenarioRecord[] = data.scenarios ?? [];
      setScenarios(list);
      if (list.length > 0 && !initialA) {
        setIdA(list[0].id);
      }
      if (list.length > 1 && !initialB) {
        setIdB(list[1].id);
      }
    } catch {
      setError('Could not connect to /api/scenarios.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadScenarios();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/scenarios/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setScenarios((prev) => prev.filter((s) => s.id !== id));
        if (idA === id) setIdA('');
        if (idB === id) setIdB('');
      }
    } finally {
      setDeletingId(null);
    }
  };

  const scenarioA = scenarios.find((s) => s.id === idA) ?? null;
  const scenarioB = scenarios.find((s) => s.id === idB) ?? null;

  const comparisonChartData =
    scenarioA && scenarioB
      ? scenarioA.estimate.costComparison.map((rowA) => {
          const rowB = scenarioB.estimate.costComparison.find((r) => r.id === rowA.id);
          return {
            option: rowA.id
              .replace('iaas-on-demand', 'On-dem IaaS')
              .replace('iaas-reserved', 'Resv. IaaS')
              .replace('paas', 'PaaS')
              .replace('saas', 'SaaS')
              .replace('on-premise', 'On-Prem'),
            [scenarioA.name]: Math.round(rowA.totalMonthlyInr),
            [scenarioB.name]: Math.round(rowB?.totalMonthlyInr ?? 0),
          };
        })
      : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
          <GitCompareArrows className="h-3.5 w-3.5" />
          Side-by-Side Scenario Comparison
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Compare Any Two Saved Scenarios
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Select two saved scenarios from Neon Postgres to inspect cost, elasticity waste, SLA breaches, and recommendations side by side.
        </p>
      </div>

      {loading ? (
        <div className="cw-card flex items-center justify-center gap-2 p-12 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          Loading saved scenarios from cloud database…
        </div>
      ) : dbMissing ? (
        <div className="cw-card border-amber-200 bg-amber-50/70 p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h2 className="text-base font-bold text-amber-900">
                Cloud Database Not Configured Yet
              </h2>
              <p className="mt-1 text-sm text-amber-800">{error}</p>
              <p className="mt-2 text-xs text-amber-800">
                Create a free Neon Postgres database (no card required), copy the connection string, and add{' '}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">DATABASE_URL</code>{' '}
                to your <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">.env.local</code> or Vercel Environment Variables.
              </p>
              <Link href="/" className="cw-btn-primary mt-4 inline-flex">
                Go to CloudWise Advisor
              </Link>
            </div>
          </div>
        </div>
      ) : error ? (
        <div className="cw-card border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          {error}
        </div>
      ) : scenarios.length < 2 ? (
        <div className="cw-card p-8 text-center">
          <p className="text-base font-semibold text-slate-900">
            Save at least 2 scenarios to compare side by side
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Currently {scenarios.length} saved scenario{scenarios.length === 1 ? '' : 's'} found in Neon Postgres.
          </p>
          <Link href="/" className="cw-btn-primary mt-4 inline-flex">
            Create &amp; Save Scenarios
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Selectors */}
          <div className="cw-card grid gap-4 p-5 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Scenario A
              </label>
              <select
                value={idA}
                onChange={(e) => setIdA(e.target.value)}
                className="cw-input"
              >
                <option value="">Select Scenario A…</option>
                {scenarios.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.estimate.recommendation.serviceModel} · {formatInr(s.estimate.cheapestOption.totalMonthlyInr)}/mo)
                  </option>
                ))}
              </select>
              {scenarioA && (
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                  <Link href={`/scenario/${scenarioA.id}`} className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                    Open shareable URL <ExternalLink className="h-3 w-3" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(scenarioA.id)}
                    disabled={deletingId === scenarioA.id}
                    className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Scenario B
              </label>
              <select
                value={idB}
                onChange={(e) => setIdB(e.target.value)}
                className="cw-input"
              >
                <option value="">Select Scenario B…</option>
                {scenarios.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.estimate.recommendation.serviceModel} · {formatInr(s.estimate.cheapestOption.totalMonthlyInr)}/mo)
                  </option>
                ))}
              </select>
              {scenarioB && (
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                  <Link href={`/scenario/${scenarioB.id}`} className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                    Open shareable URL <ExternalLink className="h-3 w-3" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(scenarioB.id)}
                    disabled={deletingId === scenarioB.id}
                    className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              )}
            </div>
          </div>

          {scenarioA && scenarioB && (
            <>
              {/* Bar chart comparison */}
              <div className="cw-card p-6">
                <h2 className="text-lg font-bold text-slate-900">
                  Total Monthly Cost Comparison (₹/month)
                </h2>
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparisonChartData} margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="option" tick={{ fill: '#334155', fontSize: 12 }} />
                      <YAxis
                        tickFormatter={(v) => formatCompactInr(Number(v))}
                        tick={{ fill: '#64748b', fontSize: 11 }}
                      />
                      <Tooltip
                        formatter={(v: number) => formatInr(v)}
                        contentStyle={{ borderRadius: '10px', fontSize: '12px' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey={scenarioA.name} fill="#2563eb" radius={[6, 6, 0, 0]} />
                      <Bar dataKey={scenarioB.name} fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Detailed metric-by-metric table */}
              <div className="cw-card overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Metric</th>
                      <th className="px-5 py-3 text-brand-700">{scenarioA.name}</th>
                      <th className="px-5 py-3 text-emerald-700">{scenarioB.name}</th>
                      <th className="px-5 py-3 text-right">Delta (B − A)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <CompareRow
                      label="Saved At"
                      a={formatShortDate(scenarioA.createdAt)}
                      b={formatShortDate(scenarioB.createdAt)}
                    />
                    <CompareRow
                      label="Recommended Model"
                      a={`${scenarioA.estimate.recommendation.serviceModel} / ${scenarioA.estimate.recommendation.deploymentModel}`}
                      b={`${scenarioB.estimate.recommendation.serviceModel} / ${scenarioB.estimate.recommendation.deploymentModel}`}
                    />
                    <CompareRow
                      label="Active Users"
                      a={scenarioA.input.users.toLocaleString('en-IN')}
                      b={scenarioB.input.users.toLocaleString('en-IN')}
                      delta={`${scenarioB.input.users - scenarioA.input.users >= 0 ? '+' : ''}${(scenarioB.input.users - scenarioA.input.users).toLocaleString('en-IN')}`}
                    />
                    <CompareRow
                      label="Peak Traffic"
                      a={`${scenarioA.estimate.trafficSummary.peakReqPerSec} req/s`}
                      b={`${scenarioB.estimate.trafficSummary.peakReqPerSec} req/s`}
                      delta={`${(scenarioB.estimate.trafficSummary.peakReqPerSec - scenarioA.estimate.trafficSummary.peakReqPerSec).toFixed(0)} req/s`}
                    />
                    <CompareRow
                      label="Storage / Data Out"
                      a={`${scenarioA.input.storageGb} GB / ${scenarioA.input.dataOutGb} GB`}
                      b={`${scenarioB.input.storageGb} GB / ${scenarioB.input.dataOutGb} GB`}
                    />
                    <CompareRow
                      label="Lowest Monthly Cost"
                      a={formatInr(scenarioA.estimate.cheapestOption.totalMonthlyInr)}
                      b={formatInr(scenarioB.estimate.cheapestOption.totalMonthlyInr)}
                      delta={formatInr(
                        scenarioB.estimate.cheapestOption.totalMonthlyInr -
                          scenarioA.estimate.cheapestOption.totalMonthlyInr
                      )}
                    />
                    <CompareRow
                      label="Over-Provisioning Waste"
                      a={`${scenarioA.estimate.elasticity.iaas.overProvisioningWastePct}%`}
                      b={`${scenarioB.estimate.elasticity.iaas.overProvisioningWastePct}%`}
                      delta={`${(
                        scenarioB.estimate.elasticity.iaas.overProvisioningWastePct -
                        scenarioA.estimate.elasticity.iaas.overProvisioningWastePct
                      ).toFixed(1)}%`}
                    />
                    <CompareRow
                      label="SLA Breach Hours (IaaS)"
                      a={`${scenarioA.estimate.elasticity.iaas.slaBreachCount} hrs`}
                      b={`${scenarioB.estimate.elasticity.iaas.slaBreachCount} hrs`}
                      delta={`${scenarioB.estimate.elasticity.iaas.slaBreachCount - scenarioA.estimate.elasticity.iaas.slaBreachCount}`}
                    />
                    <CompareRow
                      label="Optimal Mixed Plan"
                      a={`${scenarioA.estimate.mixedPlan.best.reservedCount} rsv · ${formatInr(scenarioA.estimate.mixedPlan.best.totalMonthlyInr)}/mo`}
                      b={`${scenarioB.estimate.mixedPlan.best.reservedCount} rsv · ${formatInr(scenarioB.estimate.mixedPlan.best.totalMonthlyInr)}/mo`}
                      delta={formatInr(
                        scenarioB.estimate.mixedPlan.best.totalMonthlyInr -
                          scenarioA.estimate.mixedPlan.best.totalMonthlyInr
                      )}
                    />
                    <CompareRow
                      label="On-Prem Break-Even"
                      a={
                        scenarioA.estimate.breakEven.breakEvenMonthVsCheapestCloud
                          ? `Month ${scenarioA.estimate.breakEven.breakEvenMonthVsCheapestCloud}`
                          : 'N/A (>120 mo)'
                      }
                      b={
                        scenarioB.estimate.breakEven.breakEvenMonthVsCheapestCloud
                          ? `Month ${scenarioB.estimate.breakEven.breakEvenMonthVsCheapestCloud}`
                          : 'N/A (>120 mo)'
                      }
                    />
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function CompareRow({
  label,
  a,
  b,
  delta,
}: {
  label: string;
  a: string;
  b: string;
  delta?: string;
}) {
  return (
    <tr className="hover:bg-slate-50/70">
      <td className="px-5 py-3 font-medium text-slate-700">{label}</td>
      <td className="tabular-nums px-5 py-3 font-semibold text-slate-900">{a}</td>
      <td className="tabular-nums px-5 py-3 font-semibold text-slate-900">{b}</td>
      <td className="tabular-nums px-5 py-3 text-right text-xs font-medium text-slate-500">
        {delta ?? '—'}
      </td>
    </tr>
  );
}
