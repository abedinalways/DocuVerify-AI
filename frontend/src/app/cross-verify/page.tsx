import { CrossVerifyWorkspace } from '@/components/cross-verify/cross-verify-workspace';
import { fetchCrossVerifications } from '@/lib/cross-verify-api';
import { fetchDocuments } from '@/lib/documents-api';

export const dynamic = 'force-dynamic';

export default async function CrossVerifyPage() {
  const [docsRes, historyRes] = await Promise.allSettled([
    fetchDocuments({ limit: 100 }),
    fetchCrossVerifications({ limit: 20 }),
  ]);

  const allDocs = docsRes.status === 'fulfilled' ? docsRes.value.items : [];
  const readyDocuments = allDocs.filter(
    (doc) => doc.status === 'COMPLETED' || doc.status === 'NEEDS_REVIEW',
  );
  const initialVerifications =
    historyRes.status === 'fulfilled' ? historyRes.value.items : [];

  const initialError =
    docsRes.status === 'rejected'
      ? docsRes.reason instanceof Error
        ? docsRes.reason.message
        : 'Unable to load documents for cross-verification.'
      : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Cross-Document Verification
        </h1>
        <p className="text-sm text-slate-500">
          Run automated PDF-to-PDF and PDF-to-Excel/CSV financial comparisons to detect discrepancies.
        </p>
      </div>

      <CrossVerifyWorkspace
        readyDocuments={readyDocuments}
        initialVerifications={initialVerifications}
        initialError={initialError}
      />
    </div>
  );
}
