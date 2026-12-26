'use client';

import { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  LineChart,
  ReferenceLine,
  Scatter,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Layers,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  Scale,
} from 'lucide-react';
import type { EstimateResponse } from '@/lib/types';
import { formatCompactInr, formatInr, formatNumber } from '@/lib/format';
import type { IaaSVmSizeId } from '@/config/cloudwise.config';

interface Props {
  estimate: EstimateResponse;
}

type SimView = 'selected' | 'paas' | IaaSVmSizeId;

export function EstimateResults({ estimate }: Props) {
  const [simView, setSimView] = useState<SimView>('selected');
  const [showHourlyTable, setShowHourlyTable] = useState(false);

  const activeSim =
    simView === 'selected'
      ? estimate.elasticity.iaas
      : simView === 'paas'
      ? estimate.elasticity.paas
      : estimate.elasticity.iaasBySize[simView];

  // Cost chart data (separate compute, storage, transfer!)
  const costChartData = estimate.costComparison.map((row) => ({
    name: row.label
      .replace('On-demand IaaS', 'On-dem IaaS')
      .replace('Reserved IaaS', 'Resv. IaaS')
      .replace('PaaS App Instances', 'PaaS')
      .replace('SaaS Subscription', 'SaaS')
      .replace('On-premise Server', 'On-Prem'),
    Compute: Math.round(row.computeMonthlyInr),
    Storage: Math.round(row.storageMonthlyInr),
    Transfer: Math.round(row.transferMonthlyInr),
    total: Math.round(row.totalMonthlyInr),
  }));

  // Elasticity chart data with explicit breach scatter marker
  const elasticityChartData = activeSim.hourly.map((pt) => ({
    ...pt,
    breachMarker: pt.isSlaBreach ? pt.instancesNeeded : null,
  }));

  // Mixed plan curve data
  const mixedCurveData = estimate.mixedPlan.curveForBestVm.map((c) => ({
    reservedCount: c.reservedCount,
    label: `${c.reservedCount} Rsv`,
    Reserved: Math.round(c.reservedComputeMonthlyInr),
    OnDemand: Math.round(c.onDemandComputeMonthlyInr),
    TotalCompute: Math.round(c.totalComputeMonthlyInr),
  }));

  const be = estimate.breakEven;
  const breakEvenMonth = be.breakEvenMonthVsCheapestCloud;

  return (
    <div className="space-y-6">
      {/* Recommendation Hero */}
      <section className="cw-card overflow-hidden border-brand-200/80">
        <div className="bg-gradient-to-r from-brand-700 via-brand-600 to-indigo-600 px-6 py-5 text-white">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-100">
                <Sparkles className="h-3.5 w-3.5" />
                CloudWise Recommendation
              </div>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
                {estimate.recommendation.serviceModel}{' '}
                <span className="font-normal text-blue-200">on</span>{' '}
                {estimate.recommendation.deploymentModel} Cloud
              </h2>
              <p className="mt-1 text-sm text-blue-100">
                Rule {estimate.recommendation.serviceRuleId} (Service Model) · Rule{' '}
                {estimate.recommendation.deploymentRuleId} (Deployment Model) · Auto-sized:{' '}
                VM {estimate.selectedVmSize.toUpperCase()}
              </p>
            </div>
            <div className="rounded-xl bg-white/15 px-4 py-2.5 text-right backdrop-blur-sm">
              <div className="text-[11px] font-medium uppercase tracking-wide text-blue-100">
                Lowest Monthly Option
              </div>
              <div className="tabular-nums text-2xl font-bold">
                {formatInr(estimate.cheapestOption.totalMonthlyInr)}
                <span className="text-xs font-normal text-blue-100">/mo</span>
              </div>
              <div className="text-xs text-blue-100">{estimate.cheapestOption.label}</div>
            </div>
          </div>
        </div>

        <div className="grid gap-4 p-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                <Layers className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Service Model · Rule {estimate.recommendation.serviceRuleId}
                </p>
                <p className="text-sm font-bold text-slate-900">
                  {estimate.recommendation.serviceModel}
                </p>
              </div>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              {estimate.recommendation.serviceReason}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Deployment Model · Rule {estimate.recommendation.deploymentRuleId}
                </p>
                <p className="text-sm font-bold text-slate-900">
                  {estimate.recommendation.deploymentModel} Cloud
                </p>
              </div>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              {estimate.recommendation.deploymentReason}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/50 px-6 py-3">
          <span className="text-xs font-medium text-slate-500">Key drivers:</span>
          {estimate.recommendation.keyDrivers.map((driver) => (
            <span
              key={driver}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700"
            >
              {driver}
            </span>
          ))}
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Peak / Avg Traffic"
          value={`${formatNumber(estimate.trafficSummary.peakReqPerSec)} req/s`}
          sub={`Avg ${formatNumber(estimate.trafficSummary.avgReqPerSec)} req/s · ${estimate.trafficSummary.peakToAvgRatio}x ratio`}
          tone="blue"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiCard
          label="Over-Provisioning Waste"
          value={`${activeSim.overProvisioningWastePct}%`}
          sub={`${activeSim.overProvisioningWasteHoursPerDay} idle inst-hrs/day vs fixed peak`}
          tone="amber"
          icon={<Cpu className="h-4 w-4" />}
        />
        <KpiCard
          label="Monthly Scaling Savings"
          value={formatInr(activeSim.moneySavedMonthlyInr)}
          sub={`${formatInr(activeSim.moneySavedDailyInr)}/day saved (${simView === 'paas' ? 'PaaS' : 'IaaS'})`}
          tone="emerald"
          icon={<TrendingDown className="h-4 w-4" />}
        />
        <KpiCard
          label="SLA Breach Hours"
          value={`${activeSim.slaBreachCount} / 24h`}
          sub={
            activeSim.slaBreachCount > 0
              ? `Due to ${activeSim.scaleUpDelayHours}h scale-up delay`
              : 'All hours meet 70% target util'
          }
          tone={activeSim.slaBreachCount > 0 ? 'rose' : 'emerald'}
          icon={
            activeSim.slaBreachCount > 0 ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )
          }
        />
      </section>

      {/* Monthly Cost Comparison */}
      <section className="cw-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              30-Day Monthly Cost Comparison
            </h3>
            <p className="text-sm text-slate-500">
              Compute, storage (₹2/GB-mo), and data transfer out (₹5/GB) shown separately for all 5 options.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            720 billing hours
          </span>
        </div>

        <div className="mt-5 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={costChartData} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: '#334155', fontSize: 12 }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatCompactInr(Number(v))}
                tick={{ fill: '#64748b', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(value: number, name: string) => [formatInr(value), name]}
                contentStyle={{
                  borderRadius: '10px',
                  borderColor: '#cbd5e1',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="Compute" stackId="a" fill="#2563eb" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Storage" stackId="a" fill="#0ea5e9" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Transfer" stackId="a" fill="#f59e0b" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        {estimate.input.dataOnCampus && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Data must stay on campus: the public cloud prices below are for comparison only and do not meet this rule on their own.
          </p>
        )}

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <th className="px-4 py-3">Option</th>
                <th className="px-4 py-3 text-right">Compute</th>
                <th className="px-4 py-3 text-right">Storage</th>
                <th className="px-4 py-3 text-right">Transfer Out</th>
                <th className="px-4 py-3 text-right">Total / Month</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {estimate.costComparison.map((row) => (
                <tr
                  key={row.id}
                  className={row.isCheapest ? 'bg-emerald-50/60' : 'hover:bg-slate-50/70'}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{row.label}</span>
                      {row.isCheapest && (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                          Lowest
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{row.detail}</p>
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right font-medium text-slate-800">
                    {formatInr(row.computeMonthlyInr)}
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right text-slate-600">
                    {formatInr(row.storageMonthlyInr)}
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right text-slate-600">
                    {formatInr(row.transferMonthlyInr)}
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right text-base font-bold text-slate-900">
                    {formatInr(row.totalMonthlyInr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 24-Hour Elasticity Simulator */}
      <section className="cw-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              24-Hour Elasticity Simulator
            </h3>
            <p className="text-sm text-slate-500">
              Needed instances = ceil(req/s ÷ (capacity × {Math.round(activeSim.targetUtilisation * 100)}%)), min{' '}
              {activeSim.minInstances}. New instances take {activeSim.scaleUpDelayHours}h to come online.
            </p>
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
            {(
              [
                { id: 'selected', label: `IaaS (${estimate.selectedVmSize.toUpperCase()})` },
                { id: 'paas', label: 'PaaS' },
                { id: 'small', label: 'VM Small' },
                { id: 'medium', label: 'VM Med' },
                { id: 'large', label: 'VM Large' },
              ] as { id: SimView; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSimView(tab.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  simView === tab.id
                    ? 'bg-white text-brand-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* SLA Breach Alert Banner */}
        {activeSim.slaBreachCount > 0 ? (
          <div className="mt-4 flex flex-wrap items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <span className="font-semibold">
                {activeSim.slaBreachCount} SLA Breach Hour{activeSim.slaBreachCount > 1 ? 's' : ''}:
              </span>{' '}
              Because scaling up takes {activeSim.scaleUpDelayHours} hour, traffic exceeded active
              capacity at{' '}
              <span className="font-mono text-xs font-semibold">
                {activeSim.slaBreachHours
                  .map((h) => `${String(h).padStart(2, '0')}:00`)
                  .join(', ')}
              </span>
              . Consider predictive pre-warming or a Mixed Plan base reservation.
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              <strong>Zero SLA breaches</strong> on {activeSim.targetLabel} with the current{' '}
              {activeSim.scaleUpDelayHours}-hour scale-up delay.
            </span>
          </div>
        )}

        <div className="mt-5 h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={elasticityChartData}
              margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#475569', fontSize: 11 }}
                interval={1}
                angle={-30}
                textAnchor="end"
                height={44}
              />
              <YAxis
                allowDecimals={false}
                label={{
                  value: 'Instances',
                  angle: -90,
                  position: 'insideLeft',
                  style: { fill: '#64748b', fontSize: 12 },
                }}
                tick={{ fill: '#475569', fontSize: 11 }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '10px',
                  borderColor: '#cbd5e1',
                  fontSize: '12px',
                }}
                formatter={(val, name) => {
                  const formatted = Array.isArray(val) ? val.join(' – ') : String(val ?? '');
                  if (name === 'breachMarker') return [formatted, 'SLA Breach (Needed)'];
                  return [formatted, String(name)];
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="stepAfter"
                dataKey="fixedPeakInstances"
                name="Fixed Provisioning (Peak)"
                stroke="#94a3b8"
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
              />
              <Area
                type="stepAfter"
                dataKey="instancesNeeded"
                name="Instances Needed (Target)"
                fill="#dbeafe"
                stroke="#2563eb"
                strokeWidth={2.5}
              />
              <Line
                type="stepAfter"
                dataKey="activeInstances"
                name="Active Instances (1h Delay)"
                stroke="#059669"
                strokeWidth={2}
                dot={false}
              />
              <Scatter
                dataKey="breachMarker"
                name="SLA Breach Hour"
                fill="#e11d48"
                shape="circle"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Metrics Row */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="text-xs font-medium text-slate-500">Fixed Peak Provisioning</div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-slate-900">
              {activeSim.peakInstances} inst · {formatInr(activeSim.dailyFixedCostInr * 30)}/mo
            </div>
            <div className="text-xs text-slate-500">
              {activeSim.totalFixedInstanceHoursPerDay} inst-hrs/day billed
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="text-xs font-medium text-slate-500">Elastic Scaling Demand</div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-brand-700">
              {activeSim.totalElasticInstanceHoursPerDay} inst-hrs/day ·{' '}
              {formatInr(activeSim.dailyElasticCostInr * 30)}/mo
            </div>
            <div className="text-xs text-slate-500">
              ₹{activeSim.hourlyRateInr}/hr · {activeSim.capacityPerInstanceReqPerSec} req/s cap
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
            <div className="text-xs font-medium text-emerald-800">Elasticity Savings</div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-emerald-700">
              {formatInr(activeSim.moneySavedMonthlyInr)}/mo ({activeSim.overProvisioningWastePct}%)
            </div>
            <div className="text-xs text-emerald-700">
              Avoids {activeSim.overProvisioningWasteHoursPerDay} wasted inst-hrs every day
            </div>
          </div>
        </div>

        {/* Collapsible 24-hour detail table */}
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowHourlyTable((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-800"
          >
            {showHourlyTable ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            {showHourlyTable ? 'Hide' : 'Show'} hour-by-hour simulation table
          </button>

          {showHourlyTable && (
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Hour</th>
                    <th className="px-3 py-2 text-right font-semibold">Traffic (req/s)</th>
                    <th className="px-3 py-2 text-right font-semibold">Needed</th>
                    <th className="px-3 py-2 text-right font-semibold">Active (1h delay)</th>
                    <th className="px-3 py-2 text-right font-semibold">Fixed Peak</th>
                    <th className="px-3 py-2 text-right font-semibold">Util %</th>
                    <th className="px-3 py-2 font-semibold">SLA Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeSim.hourly.map((pt) => (
                    <tr
                      key={pt.hour}
                      className={pt.isSlaBreach ? 'bg-rose-50/70' : 'hover:bg-slate-50'}
                    >
                      <td className="px-3 py-1.5 font-mono font-medium text-slate-800">
                        {pt.label}
                      </td>
                      <td className="tabular-nums px-3 py-1.5 text-right">{pt.reqPerSec}</td>
                      <td className="tabular-nums px-3 py-1.5 text-right font-semibold text-brand-700">
                        {pt.instancesNeeded}
                      </td>
                      <td className="tabular-nums px-3 py-1.5 text-right">{pt.activeInstances}</td>
                      <td className="tabular-nums px-3 py-1.5 text-right text-slate-500">
                        {pt.fixedPeakInstances}
                      </td>
                      <td className="tabular-nums px-3 py-1.5 text-right">{pt.utilizationPct}%</td>
                      <td className="px-3 py-1.5">
                        {pt.isSlaBreach ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-rose-700">
                            BREACH (-{pt.shortfallInstances})
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-700">
                            OK
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Bonus Features Grid: Mixed Plan + Break-Even */}
      <section className="grid gap-6 xl:grid-cols-2">
        {/* Bonus 1: Mixed Plan Optimizer */}
        <div className="cw-card flex flex-col p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                Mixed Plan Optimizer
              </span>
              <h3 className="mt-1.5 text-lg font-bold text-slate-900">
                Reserved Base + On-Demand Peak
              </h3>
              <p className="text-xs text-slate-500">
                Tests every VM size and base reservation count to find the mathematically cheapest hybrid IaaS mix.
              </p>
            </div>
            <Scale className="h-5 w-5 text-indigo-600 shrink-0" />
          </div>

          <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-indigo-800">Optimal Mix Found</div>
                <div className="mt-0.5 text-base font-bold text-slate-900">
                  {estimate.mixedPlan.best.reservedCount} Reserved + On-demand peaks ({estimate.mixedPlan.best.vmName})
                </div>
                <div className="text-xs text-slate-600">
                  Compute: {formatInr(estimate.mixedPlan.best.reservedComputeMonthlyInr)} reserved +{' '}
                  {formatInr(estimate.mixedPlan.best.onDemandComputeMonthlyInr)} on-demand
                </div>
              </div>
              <div className="text-right">
                <div className="tabular-nums text-xl font-bold text-indigo-700">
                  {formatInr(estimate.mixedPlan.best.totalMonthlyInr)}
                  <span className="text-xs font-normal">/mo</span>
                </div>
                <div className="text-xs font-semibold text-emerald-700">
                  {estimate.mixedPlan.savingsPctVsBestPure >= 0
                    ? `Saves ${estimate.mixedPlan.savingsPctVsBestPure}% vs best pure IaaS`
                    : 'Matches pure plan'}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 h-60 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mixedCurveData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#475569', fontSize: 11 }} />
                <YAxis
                  tickFormatter={(v) => formatCompactInr(Number(v))}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [formatInr(value), name]}
                  contentStyle={{ borderRadius: '10px', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Reserved" stackId="m" fill="#4f46e5" name="Reserved Base" />
                <Bar dataKey="OnDemand" stackId="m" fill="#38bdf8" name="On-Demand Burst" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Bonus 2: On-Premise Break-Even Chart */}
        <div className="cw-card flex flex-col p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                Break-Even Analysis
              </span>
              <h3 className="mt-1.5 text-lg font-bold text-slate-900">
                On-Premise vs Cloud Cumulative Cost
              </h3>
              <p className="text-xs text-slate-500">
                Includes {be.onPremiseServers} × ₹2.4L upfront server CapEx + ₹3,000/mo power &amp; upkeep per server.
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-amber-800">
                  Break-Even vs {be.cheapestCloudLabel}
                </div>
                <div className="mt-0.5 text-base font-bold text-slate-900">
                  {breakEvenMonth !== null
                    ? `Month ${breakEvenMonth} (${(breakEvenMonth / 12).toFixed(1)} yrs)`
                    : 'Never within 120 months'}
                </div>
                <div className="text-xs text-slate-600">
                  Upfront CapEx: {formatInr(be.onPremiseUpfrontCapexInr)} · Recurring:{' '}
                  {formatInr(be.onPremiseMonthlyRecurringInr)}/mo
                </div>
              </div>
              <div className="text-right text-xs text-slate-600 space-y-0.5 tabular-nums">
                <div>vs On-demand: {be.breakEvenMonthVsOnDemand ? `Mo ${be.breakEvenMonthVsOnDemand}` : 'N/A'}</div>
                <div>vs Reserved: {be.breakEvenMonthVsReserved ? `Mo ${be.breakEvenMonthVsReserved}` : 'N/A'}</div>
                <div>vs PaaS: {be.breakEvenMonthVsPaas ? `Mo ${be.breakEvenMonthVsPaas}` : 'N/A'}</div>
              </div>
            </div>
          </div>

          <div className="mt-4 h-60 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={be.series} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tickFormatter={(m) => `M${m}`}
                  tick={{ fill: '#475569', fontSize: 11 }}
                />
                <YAxis
                  tickFormatter={(v) => formatCompactInr(Number(v))}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                />
                <Tooltip
                  labelFormatter={(m) => `Month ${m}`}
                  formatter={(value: number, name: string) => [formatInr(value), name]}
                  contentStyle={{ borderRadius: '10px', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="onPremiseCumulativeInr"
                  name="On-Premise"
                  stroke="#d97706"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="iaasOnDemandCumulativeInr"
                  name="On-demand IaaS"
                  stroke="#2563eb"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="paasCumulativeInr"
                  name="PaaS"
                  stroke="#059669"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="mixedCumulativeInr"
                  name="Mixed Plan"
                  stroke="#7c3aed"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
                {breakEvenMonth !== null && breakEvenMonth <= be.chartMonths && (
                  <ReferenceLine
                    x={breakEvenMonth}
                    stroke="#b45309"
                    strokeDasharray="3 3"
                    label={{
                      value: `BE M${breakEvenMonth}`,
                      position: 'insideTopRight',
                      fill: '#92400e',
                      fontSize: 10,
                    }}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  tone,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  tone: 'blue' | 'amber' | 'emerald' | 'rose';
  icon: React.ReactNode;
}) {
  const toneStyles = {
    blue: 'bg-brand-50 text-brand-700',
    amber: 'bg-amber-50 text-amber-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    rose: 'bg-rose-50 text-rose-700',
  }[tone];

  return (
    <div className="cw-card p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${toneStyles}`}>
          {icon}
        </span>
      </div>
      <div className="tabular-nums mt-2 text-xl font-bold tracking-tight text-slate-900">
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-500">{sub}</div>
    </div>
  );
}
