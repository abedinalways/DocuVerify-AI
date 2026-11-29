import { DashboardClient } from '@/components/dashboard/dashboard-client';
import { fetchDocuments, fetchOverviewStats } from '@/lib/documents-api';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const [docsResult, statsResult] = await Promise.allSettled([
    fetchDocuments({ limit: 30 }),
    fetchOverviewStats(),
  ]);

  const initialDocuments =
    docsResult.status === 'fulfilled' ? docsResult.value.items : [];
  const initialStats =
    statsResult.status === 'fulfilled' ? statsResult.value : null;

  const initialError =
    docsResult.status === 'rejected'
      ? docsResult.reason instanceof Error
        ? docsResult.reason.message
        : 'Unable to reach backend API.'
      : null;

  return (
    <DashboardClient
      initialDocuments={initialDocuments}
      initialStats={initialStats}
      initialError={initialError}
    />
  );
}
