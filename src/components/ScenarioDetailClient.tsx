'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  FileDown,
  GitCompareArrows,
  ArrowLeft,
  Calendar,
} from 'lucide-react';
import type { SavedScenarioRecord } from '@/lib/types';
import { EstimateResults } from '@/components/EstimateResults';
import { exportEstimateToPdf } from '@/lib/pdf-export';
import { formatShortDate } from '@/lib/format';

export function ScenarioDetailClient({ scenario }: { scenario: SavedScenarioRecord }) {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this shareable link:', url);
    }
  };

  const handleExportPdf = () => {
    exportEstimateToPdf(scenario.estimate, window.location.href);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-brand-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to CloudWise Advisor
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {scenario.name}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="font-mono rounded bg-slate-100 px-2 py-0.5 text-slate-700">
              ID: {scenario.id}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              Saved {formatShortDate(scenario.createdAt)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleCopyLink} className="cw-btn-secondary">
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Share Link
              </>
            )}
          </button>
          <Link href={`/compare?a=${scenario.id}`} className="cw-btn-secondary">
            <GitCompareArrows className="h-4 w-4" />
            Compare
          </Link>
          <button type="button" onClick={handleExportPdf} className="cw-btn-primary">
            <FileDown className="h-4 w-4" />
            Export PDF
          </button>
        </div>
      </div>

      <EstimateResults estimate={scenario.estimate} />
    </div>
  );
}
