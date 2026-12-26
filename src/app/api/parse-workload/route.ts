import { NextRequest, NextResponse } from 'next/server';
import { parseWorkloadFromEnglish } from '@/lib/nl-parser';
import { formatZodError, parseWorkloadPromptSchema } from '@/lib/validation';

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

  const parsed = parseWorkloadPromptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Validation failed',
        message: formatZodError(parsed.error),
      },
      { status: 400 }
    );
  }

  const result = await parseWorkloadFromEnglish(parsed.data.description);
  return NextResponse.json(result, { status: 200 });
}
