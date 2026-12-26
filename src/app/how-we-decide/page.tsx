import Link from 'next/link';
import { BookOpen, Layers, ShieldCheck, SlidersHorizontal, Terminal } from 'lucide-react';
import {
  ABES_RATE_CARD,
  DECISION_RULES,
  SYSTEM_PARAMETERS,
} from '@/config/cloudwise.config';

export default function HowWeDecidePage() {
  const serviceRules = DECISION_RULES.filter((r) => r.category === 'Service Model');
  const deployRules = DECISION_RULES.filter((r) => r.category === 'Deployment Model');

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div>
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
          <BookOpen className="h-3.5 w-3.5" />
          Transparent Decision Rules
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
          How CloudWise Decides
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
          Every recommendation, cost estimate, and SLA breach calculation is deterministic and driven directly by{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            src/config/cloudwise.config.ts
          </code>{' '}
          and{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            src/lib/engine.ts
          </code>
          . Rules are evaluated in priority order; the first matching rule wins.
        </p>
      </div>

      {/* Service Model Rules */}
      <section className="cw-card overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <Layers className="h-5 w-5 text-brand-600" />
          <h2 className="text-lg font-bold text-slate-900">
            1. Service Model Rules (IaaS / PaaS / SaaS)
          </h2>
        </div>
        <div className="divide-y divide-slate-100">
          {serviceRules.map((rule) => (
            <div key={rule.id} className="grid gap-3 px-6 py-4 sm:grid-cols-12 sm:items-start">
              <div className="sm:col-span-2 flex items-center gap-2">
                <span className="rounded-lg bg-brand-600 px-2.5 py-1 font-mono text-xs font-bold text-white">
                  {rule.id}
                </span>
                <span className="text-xs font-semibold text-slate-500">P{rule.priority}</span>
              </div>
              <div className="sm:col-span-10">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">IF</span>
                  <span className="text-sm text-slate-800">{rule.condition}</span>
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                    → {rule.outcome}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{rule.rationale}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Deployment Model Rules */}
      <section className="cw-card overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <ShieldCheck className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-slate-900">
            2. Deployment Model Rules (Public / Private / Hybrid / Community)
          </h2>
        </div>
        <div className="divide-y divide-slate-100">
          {deployRules.map((rule) => (
            <div key={rule.id} className="grid gap-3 px-6 py-4 sm:grid-cols-12 sm:items-start">
              <div className="sm:col-span-2 flex items-center gap-2">
                <span className="rounded-lg bg-indigo-600 px-2.5 py-1 font-mono text-xs font-bold text-white">
                  {rule.id}
                </span>
                <span className="text-xs font-semibold text-slate-500">P{rule.priority}</span>
              </div>
              <div className="sm:col-span-10">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">IF</span>
                  <span className="text-sm text-slate-800">{rule.condition}</span>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                    → {rule.outcome}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{rule.rationale}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* System Parameters + Formula */}
      <section className="cw-card p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="h-5 w-5 text-emerald-600" />
          <h2 className="text-lg font-bold text-slate-900">
            3. System Parameters &amp; Elasticity Formula
          </h2>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 font-mono text-xs text-emerald-900 sm:text-sm">
          instances_needed(hour) = max({SYSTEM_PARAMETERS.minInstances}, ceil(req_per_sec ÷ (instance_capacity × {SYSTEM_PARAMETERS.targetUtilisation})))
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <ParamTile
            label="Target Utilisation"
            value={`${Math.round(SYSTEM_PARAMETERS.targetUtilisation * 100)}% per instance`}
          />
          <ParamTile
            label="Minimum Instances"
            value={`${SYSTEM_PARAMETERS.minInstances} at every hour`}
          />
          <ParamTile
            label="Scale-Up Delay"
            value={`${SYSTEM_PARAMETERS.scaleUpDelayHours} hour`}
          />
          <ParamTile
            label="Billing Month"
            value={`${SYSTEM_PARAMETERS.daysPerMonth} days (${SYSTEM_PARAMETERS.hoursPerMonth} hrs)`}
          />
          <ParamTile
            label="Reserved Discount"
            value={`${Math.round(ABES_RATE_CARD.reservedIaaS.discountRate * 100)}% off (all 720h)`}
          />
          <ParamTile
            label="On-Premise Amortization"
            value={`${SYSTEM_PARAMETERS.onPremAmortizationMonths} months`}
          />
        </div>
      </section>

      {/* ABES Cloud Rate Card */}
      <section className="cw-card overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4">
          <h2 className="text-lg font-bold text-slate-900">
            4. ABES Cloud Rate Card (Fictional)
          </h2>
          <p className="text-xs text-slate-500">All costs are simulated. Nothing is actually billed.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-6 py-3">Option</th>
                <th className="px-6 py-3">Price</th>
                <th className="px-6 py-3">Capacity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {Object.values(ABES_RATE_CARD.iaasVms).map((vm) => (
                <tr key={vm.id}>
                  <td className="px-6 py-2.5 font-medium text-slate-900">{vm.name}</td>
                  <td className="px-6 py-2.5 text-slate-700">₹{vm.hourlyRateInr} per hour</td>
                  <td className="px-6 py-2.5 text-slate-700">{vm.capacityReqPerSec} req/s</td>
                </tr>
              ))}
              <tr>
                <td className="px-6 py-2.5 font-medium text-slate-900">Reserved IaaS (any size)</td>
                <td className="px-6 py-2.5 text-slate-700">40% off, charged for all 720 hours/mo</td>
                <td className="px-6 py-2.5 text-slate-700">Same as on-demand</td>
              </tr>
              <tr>
                <td className="px-6 py-2.5 font-medium text-slate-900">PaaS app instance</td>
                <td className="px-6 py-2.5 text-slate-700">₹{ABES_RATE_CARD.paas.hourlyRateInr} per hour, scales 1 at a time</td>
                <td className="px-6 py-2.5 text-slate-700">{ABES_RATE_CARD.paas.capacityReqPerSec} req/s</td>
              </tr>
              <tr>
                <td className="px-6 py-2.5 font-medium text-slate-900">SaaS subscription</td>
                <td className="px-6 py-2.5 text-slate-700">₹{ABES_RATE_CARD.saas.pricePerUserPerMonthInr} per user per month</td>
                <td className="px-6 py-2.5 text-slate-700">Unlimited</td>
              </tr>
              <tr>
                <td className="px-6 py-2.5 font-medium text-slate-900">On-premise server (= VM Large)</td>
                <td className="px-6 py-2.5 text-slate-700">₹2,40,000 over 36 months + ₹3,000/mo power &amp; upkeep</td>
                <td className="px-6 py-2.5 text-slate-700">{ABES_RATE_CARD.onPremise.capacityReqPerSec} req/s</td>
              </tr>
              <tr>
                <td className="px-6 py-2.5 font-medium text-slate-900">Storage</td>
                <td className="px-6 py-2.5 text-slate-700">₹{ABES_RATE_CARD.storagePerGbMonthInr} per GB-month</td>
                <td className="px-6 py-2.5 text-slate-400">—</td>
              </tr>
              <tr>
                <td className="px-6 py-2.5 font-medium text-slate-900">Data transfer out</td>
                <td className="px-6 py-2.5 text-slate-700">₹{ABES_RATE_CARD.dataTransferOutPerGbInr} per GB</td>
                <td className="px-6 py-2.5 text-slate-400">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* REST API quick snippet */}
      <section className="cw-card p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Terminal className="h-5 w-5 text-slate-700" />
          <h2 className="text-lg font-bold text-slate-900">5. REST API Quick Reference</h2>
        </div>
        <p className="text-sm text-slate-600">
          Use <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">POST /api/estimate</code>{' '}
          to integrate CloudWise programmatically.
        </p>
        <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-relaxed text-slate-100">
{`curl -X POST https://<your-app>.vercel.app/api/estimate \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "Food Delivery Startup",
    "users": 600,
    "hourlyTraffic": [45,25,15,10,10,18,35,65,90,110,150,260,390,360,210,130,145,220,370,460,430,310,180,90],
    "storageGb": 250,
    "dataOutGb": 1200,
    "needsOsControl": false,
    "dataOnCampus": false
  }'`}
        </pre>
        <div className="pt-2">
          <Link href="/" className="cw-btn-primary inline-flex">
            Try It in the Advisor
          </Link>
        </div>
      </section>
    </div>
  );
}

function ParamTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-0.5 text-sm font-bold text-slate-900">{value}</div>
    </div>
  );
}
