import { SearchWorkspace } from '@/components/search/search-workspace';
import { searchDocuments } from '@/lib/search-api';

export const dynamic = 'force-dynamic';

export default async function SearchPage() {
  let initialResults = null;
  let initialError: string | null = null;

  try {
    initialResults = await searchDocuments({ mode: 'hybrid', limit: 15 });
  } catch (error) {
    initialError =
      error instanceof Error ? error.message : 'Unable to load search index.';
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Document Search & Filtering
        </h1>
        <p className="text-sm text-slate-500">
          Search across processed invoices using pgvector semantic similarity, full-text keywords, and structured filters.
        </p>
      </div>

      <SearchWorkspace
        initialResults={initialResults}
        initialError={initialError}
      />
    </div>
  );
}
