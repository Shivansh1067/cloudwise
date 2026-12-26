import { NextRequest, NextResponse } from 'next/server';
import {
  DatabaseNotConfiguredError,
  deleteScenarioById,
  getScenarioById,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !/^[A-Za-z0-9_-]{4,32}$/.test(id)) {
    return NextResponse.json({ error: 'Invalid scenario ID.' }, { status: 400 });
  }

  try {
    const scenario = await getScenarioById(id);
    if (!scenario) {
      return NextResponse.json({ error: 'Scenario not found.' }, { status: 404 });
    }
    return NextResponse.json(scenario, { status: 200 });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json(
        { error: 'Database not configured', message: err.message },
        { status: 503 }
      );
    }
    console.error('Failed to fetch scenario:', err);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !/^[A-Za-z0-9_-]{4,32}$/.test(id)) {
    return NextResponse.json({ error: 'Invalid scenario ID.' }, { status: 400 });
  }

  try {
    const deleted = await deleteScenarioById(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Scenario not found.' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id }, { status: 200 });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json(
        { error: 'Database not configured', message: err.message },
        { status: 503 }
      );
    }
    console.error('Failed to delete scenario:', err);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }
}
