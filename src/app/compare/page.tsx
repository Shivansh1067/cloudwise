import { CompareClient } from '@/components/CompareClient';

export const dynamic = 'force-dynamic';

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const sp = await searchParams;
  return <CompareClient initialA={sp.a} initialB={sp.b} />;
}
