import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { DatabaseNotConfiguredError, getScenarioById } from '@/lib/db';
import { ScenarioDetailClient } from '@/components/ScenarioDetailClient';

export const dynamic = 'force-dynamic';

export default async function ScenarioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let scenario = null;
  let dbMissing = false;

  try {
    scenario = await getScenarioById(id);
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      dbMissing = true;
    } else {
      throw err;
    }
  }

  if (dbMissing) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="cw-card border-amber-200 bg-amber-50 p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-amber-600" />
            <div>
              <h1 className="text-lg font-bold text-amber-900">
                Database Not Configured
              </h1>
              <p className="mt-1 text-sm text-amber-800">
                Set <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">DATABASE_URL</code>{' '}
                to your Neon Postgres connection string to load shared scenario{' '}
                <code className="font-mono">{id}</code>.
              </p>
              <Link href="/" className="cw-btn-primary mt-4 inline-flex">
                Back to Advisor
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!scenario) {
    notFound();
  }

  return <ScenarioDetailClient scenario={scenario} />;
}
