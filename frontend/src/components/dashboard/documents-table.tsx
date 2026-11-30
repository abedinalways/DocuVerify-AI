'use client';

import { StatusBadge } from '@/components/ui/status-badge';
import { buildDocumentsSummaryCsv, triggerCsvDownload } from '@/lib/csv-export';
import { reprocessDocument } from '@/lib/documents-api';
import {
  formatBytes,
  formatDateTime,
  formatDurationMs,
  formatPercent,
} from '@/lib/formatters';
import { DocumentStatus, DocumentSummary } from '@/types/document';
import { ArrowRight, Download, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

interface DocumentsTableProps {
  documents: DocumentSummary[];
  activeStatus: DocumentStatus | 'ALL';
  onStatusChange: (status: DocumentStatus | 'ALL') => void;
  onReprocessTriggered: () => void;
}

const STATUS_TABS: Array<{ label: string; value: DocumentStatus | 'ALL' }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Processing', value: 'PROCESSING' },
  { label: 'Needs Review', value: 'NEEDS_REVIEW' },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Failed', value: 'FAILED' },
];

export function DocumentsTable({
  documents,
  activeStatus,
  onStatusChange,
  onReprocessTriggered,
}: DocumentsTableProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleReprocess = async (id: string) => {
    setBusyId(id);
    setActionError(null);
    try {
      await reprocessDocument(id);
      onReprocessTriggered();
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Failed to requeue document.',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Processing Queue & Documents
          </h2>
          <p className="text-xs text-slate-500">
            Active jobs refresh automatically until extraction and validation complete.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => onStatusChange(tab.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                activeStatus === tab.value
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}

          <button
            type="button"
            disabled={documents.length === 0}
            onClick={() =>
              triggerCsvDownload(
                'docuverify-documents-summary.csv',
                buildDocumentsSummaryCsv(documents),
              )
            }
            title={
              documents.length > 0
                ? 'Download visible documents summary as CSV'
                : 'No documents in current view to export'
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-teal-700" />
            Export CSV
          </button>
        </div>
      </div>

      {actionError && (
        <div className="mx-6 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {actionError}
        </div>
      )}

      {documents.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-slate-500">
          No documents found for this filter. Upload files above to begin processing.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-6 py-3">Document</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3">OCR / Speed</th>
                <th className="px-4 py-3">Invoices / Issues</th>
                <th className="px-4 py-3">Uploaded</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {documents.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50/80">
                  <td className="px-6 py-3.5">
                    <Link
                      href={`/documents/${doc.id}`}
                      className="font-medium text-slate-900 hover:text-teal-700"
                    >
                      {doc.originalFilename}
                    </Link>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {doc.documentType} · {formatBytes(doc.fileSizeBytes)}
                      {doc.pageCount ? ` · ${doc.pageCount} page(s)` : ''}
                    </div>
                    {doc.lastError && (
                      <p className="mt-1 max-w-xs truncate text-xs text-rose-600">
                        {doc.lastError}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge value={doc.status} />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="w-28">
                      <div className="flex justify-between text-xs text-slate-600">
                        <span>{doc.progressPercent}%</span>
                        {doc.pageCount ? (
                          <span>
                            {doc.processedPages}/{doc.pageCount}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full transition-all ${
                            doc.status === 'FAILED'
                              ? 'bg-rose-500'
                              : doc.status === 'NEEDS_REVIEW'
                                ? 'bg-amber-500'
                                : 'bg-teal-600'
                          }`}
                          style={{ width: `${doc.progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    <div>Conf: {formatPercent(doc.ocrConfidence)}</div>
                    <div className="text-slate-400">
                      {formatDurationMs(doc.processingTimeMs)}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <span className="font-medium text-slate-800">
                      {doc.invoiceCount} invoice(s)
                    </span>
                    {doc.issueCount > 0 && (
                      <span className="ml-2 rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                        {doc.issueCount} issue(s)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-500">
                    {formatDateTime(doc.createdAt)}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      {doc.status !== 'PROCESSING' && (
                        <button
                          type="button"
                          onClick={() => handleReprocess(doc.id)}
                          disabled={busyId === doc.id}
                          title="Reprocess document"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${
                              busyId === doc.id ? 'animate-spin' : ''
                            }`}
                          />
                          Retry
                        </button>
                      )}
                      <Link
                        href={`/documents/${doc.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        Inspect
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
