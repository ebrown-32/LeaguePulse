import type { Metadata } from 'next';
import Link from 'next/link';
import { PageLayout } from '@/components/layout/PageLayout';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { leagueConfigured } from '@/config/league';
import { DnaReport } from '../DnaView';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Scouting report' };

export default async function DnaManagerPage({ params }: { params: Promise<{ userId: string }> }) {
  if (!(await leagueConfigured())) return <ErrorMessage title="Manager DNA" message="No league configured" />;
  const { userId } = await params;
  return (
    <PageLayout title="Scouting report" 
      action={<Link href="/dna" className="text-[13px] font-semibold text-primary hover:underline">Every manager</Link>}>
      <DnaReport userId={decodeURIComponent(userId)} />
    </PageLayout>
  );
}
