import type { Metadata } from 'next';
import { PageLayout } from '@/components/layout/PageLayout';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { leagueConfigured } from '@/config/league';
import { DnaGrid } from './DnaView';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Manager DNA',
  description: 'A scouting report on every manager in the league: lineup IQ, trade record, waiver habits, draft tendencies, luck, nerve and their archetype.',
};

export default async function DnaPage() {
  if (!(await leagueConfigured())) return <ErrorMessage title="Manager DNA" message="No league configured" />;
  return (
    <PageLayout title="Manager DNA" subtitle="A scouting report on every manager.">
      <DnaGrid />
    </PageLayout>
  );
}
