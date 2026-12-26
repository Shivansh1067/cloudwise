import { NextRequest, NextResponse } from 'next/server';
import { runCloudWiseEstimate } from '@/lib/engine';
import { formatZodError, workloadInputSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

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

  const parsed = workloadInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Validation failed',
        message: formatZodError(parsed.error),
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const estimate = runCloudWiseEstimate(parsed.data);
  return NextResponse.json(estimate, { status: 200 });
}

export async function GET() {
  return NextResponse.json({
    endpoint: 'POST /api/estimate',
    description:
      'Submit a workload JSON payload to receive service/deployment recommendations, 30-day cost breakdown, 24-hour elasticity simulation, mixed-plan optimization, and break-even analysis.',
    exampleBody: {
      name: 'Food Delivery Startup',
      users: 600,
      hourlyTraffic: [
        45, 25, 15, 10, 10, 18, 35, 65, 90, 110, 150, 260,
        390, 360, 210, 130, 145, 220, 370, 460, 430, 310, 180, 90,
      ],
      storageGb: 250,
      dataOutGb: 1200,
      needsOsControl: false,
      dataOnCampus: false,
      sharedCommunity: false,
      preferredVmSize: 'auto',
    },
  });
}
