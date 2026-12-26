import { NextRequest, NextResponse } from 'next/server';
import {
  createScenario,
  DatabaseNotConfiguredError,
  isDatabaseConfigured,
  listScenarios,
} from '@/lib/db';
import { runCloudWiseEstimate } from '@/lib/engine';
import { formatZodError, saveScenarioSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        error: 'Database not configured',
        message:
          'Set DATABASE_URL to your Neon Postgres connection string to load saved scenarios.',
        configured: false,
        scenarios: [],
      },
      { status: 503 }
    );
  }

  try {
    const scenarios = await listScenarios(50);
    return NextResponse.json({ configured: true, scenarios }, { status: 200 });
  } catch (err) {
    console.error('Failed to list scenarios:', err);
    return NextResponse.json(
      {
        error: 'Database error',
        message: 'Could not fetch saved scenarios from Postgres.',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const parsed = saveScenarioSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Validation failed',
        message: formatZodError(parsed.error),
      },
      { status: 400 }
    );
  }

  try {
    const estimate = runCloudWiseEstimate(parsed.data);
    const saved = await createScenario(parsed.data.name, estimate.input, estimate);
    return NextResponse.json(saved, { status: 201 });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json(
        {
          error: 'Database not configured',
          message: err.message,
        },
        { status: 503 }
      );
    }
    console.error('Failed to save scenario:', err);
    return NextResponse.json(
      {
        error: 'Database error',
        message: 'Failed to save scenario to Neon Postgres.',
      },
      { status: 500 }
    );
  }
}
