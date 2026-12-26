import Link from 'next/link';
import { SYSTEM_PARAMETERS } from '@/config/cloudwise.config';

export function Footer() {
  return (
    <footer className="mt-14 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <p className="font-medium text-slate-700">
            CloudWise · ABES Engineering College Cloud Hackathon 2026 (25VA302 · Problem 2)
          </p>
          <p className="mt-0.5">
            All prices come from the fictional ABES Cloud rate card. Costs are simulated — nothing is billed.
            Config: {Math.round(SYSTEM_PARAMETERS.targetUtilisation * 100)}% target util · min{' '}
            {SYSTEM_PARAMETERS.minInstances} inst · {SYSTEM_PARAMETERS.scaleUpDelayHours}h scale-up delay ·{' '}
            {SYSTEM_PARAMETERS.daysPerMonth}-day month.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/how-we-decide" className="hover:text-brand-600">
            Decision Rules
          </Link>
          <Link href="/compare" className="hover:text-brand-600">
            Compare
          </Link>
          <a href="/api/estimate" target="_blank" rel="noreferrer" className="hover:text-brand-600">
            API Docs
          </a>
          <a href="/health" target="_blank" rel="noreferrer" className="hover:text-emerald-600">
            /health
          </a>
        </div>
      </div>
    </footer>
  );
}
