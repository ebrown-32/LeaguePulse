import type { Metadata } from 'next';
import { PageLayout } from '@/components/layout/PageLayout';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { leagueConfigured } from '@/config/league';
import SwingsView from './SwingsView';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Swings',
  description: 'Every matchup told as its win probability, play by play: the league\'s greatest comebacks, cruellest collapses and wildest games.',
};

export default async function SwingsPage() {
  if (!(await leagueConfigured())) return <ErrorMessage title="Swings" message="No league configured" />;
  return (
    <PageLayout title="Swings" subtitle="The league's greatest comebacks, collapses and wildest games.">
      <SwingsView />
    </PageLayout>
  );
}
