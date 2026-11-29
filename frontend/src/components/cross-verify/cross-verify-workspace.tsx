'use client';

import { StatusBadge } from '@/components/ui/status-badge';
import { extractErrorMessage } from '@/lib/api-client';
import {
  fetchCrossVerifications,
  runCrossVerification,
} from '@/lib/cross-verify-api';
import { formatDateTime } from '@/lib/formatters';
import { CrossVerificationRecord, DocumentSummary } from '@/types/document';
import { GitCompareArrows, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useState } from 'react';

interface CrossVerifyWorkspaceProps {
  readyDocuments: DocumentSummary[];
  initialVerifications: CrossVerificationRecord[];
  initialError: string | null;
}

export function CrossVerifyWorkspace({
  readyDocuments,
  initialVerifications,
  initialError,
}: CrossVerifyWorkspaceProps) {
  const [sourceId, setSourceId] = useState(readyDocuments[0]?.id ?? '');
  const [targetId, setTargetId] = useState(readyDocuments[1]?.id ?? '');
  const [history, setHistory] =
    useState<CrossVerificationRecord[]>(initialVerifications);
  const [selected, setSelected] = useState<CrossVerificationRecord | null>(
    initialVerifications[0] ?? null,
  );
  const [isRunning, setIsRunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const sourceDoc = readyDocuments.find((d) => d.id === sourceId);
  const targetDoc = readyDocuments.find((d) => d.id === targetId);
  const bothSpreadsheets =
    sourceDoc?.documentType === 'SPREADSHEET' &&
    targetDoc?.documentType === 'SPREADSHEET';
  const sameDoc = Boolean(sourceId && targetId && sourceId === targetId);

  const detectedMode =
    sourceDoc && targetDoc
      ? sourceDoc.documentType === 'SPREADSHEET' ||
        targetDoc.documentType === 'SPREADSHEET'
        ? 'PDF ↔ Excel / CSV'
        : 'PDF ↔ PDF / Image'
      : 'Select two documents';

  const handleVerify = async (event: FormEvent) => {
    event.preventDefault();
    if (!sourceId || !targetId || sameDoc || bothSpreadsheets) {
      return;
    }

    setIsRunning(true);
    setErrorMessage(null);
    try {
      const created = await runCrossVerification(sourceId, targetId);
      const updated = await fetchCrossVerifications({ limit: 20 });
      setHistory(updated.items);
      const hydrated = updated.items.find((item) => item.id === created.id) ?? created;
      setSelected(hydrated);
    } catch (error) {
      setErrorMessage(
        extractErrorMessage(error, 'Cross-verification failed.'),
      );
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Compare Document Pair
            </h2>
            <p className="text-xs text-slate-500">
              Detected Mode:{' '}
              <strong className="text-teal-700">{detectedMode}</strong>
            </p>
          </div>
        </div>

        <form
          onSubmit={handleVerify}
          className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end"
        >
          <label className="block text-xs lg:col-span-5">
            <span className="font-medium text-slate-700">Source Document</span>
            <select
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
            >
              <option value="">Select source document...</option>
              {readyDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  [{doc.documentType}] {doc.originalFilename}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs lg:col-span-5">
            <span className="font-medium text-slate-700">
              Target Document (PDF or Excel/CSV)
            </span>
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
            >
              <option value="">Select target document...</option>
              {readyDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  [{doc.documentType}] {doc.originalFilename}
                </option>
              ))}
            </select>
          </label>

          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={
                isRunning ||
                !sourceId ||
                !targetId ||
                sameDoc ||
                bothSpreadsheets
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
            >
              {isRunning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <GitCompareArrows className="h-4 w-4" />
                  Verify Pair
                </>
              )}
            </button>
          </div>
        </form>

        {sameDoc && (
          <p className="mt-3 text-xs text-amber-700">
            Select two different documents to run cross-verification.
          </p>
        )}

        {bothSpreadsheets && (
          <p className="mt-3 text-xs text-amber-700">
            At least one document must be a PDF or scanned image.
          </p>
        )}

        {errorMessage && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {errorMessage}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Verification History ({history.length})
          </h3>

          {history.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              No cross-verifications run yet.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelected(item)}
                  className={`w-full rounded-lg border p-3 text-left text-xs transition ${
                    selected?.id === item.id
                      ? 'border-teal-600 bg-teal-50/60'
                      : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {item.verificationType.replace(/_/g, ' ')}
                    </span>
                    <StatusBadge value={item.status} />
                  </div>
                  <div className="mt-1.5 truncate text-slate-700">
                    {item.sourceDocument?.originalFilename ?? item.sourceDocumentId}
                  </div>
                  <div className="truncate text-slate-500">
                    vs {item.targetDocument?.originalFilename ?? item.targetDocumentId}
                  </div>
                  <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
                    <span>
                      Match:{' '}
                      {item.matchScore !== null
                        ? `${Math.round(item.matchScore * 100)}%`
                        : '—'}
                    </span>
                    <span>{formatDateTime(item.createdAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
          {!selected ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Select a verification run or compare two documents above to inspect field discrepancies.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-semibold text-slate-900">
                      {selected.verificationType.replace(/_/g, ' ')} Report
                    </h3>
                    <StatusBadge value={selected.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {selected.summary}
                  </p>
                </div>

                {selected.matchScore !== null && (
                  <div className="text-right">
                    <span className="text-xs text-slate-500">Match Score</span>
                    <div className="text-xl font-semibold text-slate-900">
                      {Math.round(selected.matchScore * 100)}%
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-3 text-xs">
                <Link
                  href={`/documents/${selected.sourceDocumentId}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700 hover:border-teal-500"
                >
                  Source:{' '}
                  {selected.sourceDocument?.originalFilename ??
                    selected.sourceDocumentId}
                </Link>
                <Link
                  href={`/documents/${selected.targetDocumentId}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700 hover:border-teal-500"
                >
                  Target:{' '}
                  {selected.targetDocument?.originalFilename ??
                    selected.targetDocumentId}
                </Link>
              </div>

              {selected.discrepancies.length === 0 ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  All compared financial fields matched with zero discrepancies.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-xs">
                    <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                      <tr>
                        <th className="px-3.5 py-2.5">Invoice #</th>
                        <th className="px-3.5 py-2.5">Field</th>
                        <th className="px-3.5 py-2.5">Source</th>
                        <th className="px-3.5 py-2.5">Target</th>
                        <th className="px-3.5 py-2.5">Diff</th>
                        <th className="px-3.5 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {selected.discrepancies.map((diff, idx) => (
                        <tr key={idx}>
                          <td className="px-3.5 py-2.5 font-medium text-slate-800">
                            {diff.invoiceNumber ?? '—'}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-slate-700">
                            {diff.field}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700">
                            {diff.sourceValue !== null ? String(diff.sourceValue) : '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700">
                            {diff.targetValue !== null ? String(diff.targetValue) : '—'}
                          </td>
                          <td className="px-3.5 py-2.5 font-medium text-rose-700">
                            {diff.difference !== null ? diff.difference.toFixed(2) : '—'}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <StatusBadge value={diff.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
