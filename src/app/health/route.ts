import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Mandatory Hackathon Health Check Endpoint
 * Required JSON format: { "roll_no": "...", "problem": 2, "commit": "a1b2c3d" }
 */
export async function GET() {
  const rollNo = process.env.ROLL_NO?.trim() || 'PENDING_ROLL_NO';
  const commit = (
    process.env.GIT_COMMIT_SHA ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.BUILD_COMMIT_SHA ||
    'dev'
  ).slice(0, 7);

  return NextResponse.json(
    {
      roll_no: rollNo,
      problem: 2,
      commit,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );
}
