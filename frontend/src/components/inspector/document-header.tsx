'use client';

import { StatusBadge } from '@/components/ui/status-badge';
import {
  formatBytes,
  formatDateTime,
  formatDurationMs,
  formatPercent,
} from '@/lib/formatters';
import { DocumentDetail } from '@/types/document';
import { ArrowLeft, Download, RefreshCw, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

interface DocumentHeaderProps {
  document: DocumentDetail;
  isBusy: boolean;
  canDownloadCsv: boolean;
  onDownloadCsv: () => void;
  onRevalidate: () => void;
  onReprocess: () => void;
}

export function DocumentHeader({
  document,
  isBusy,
  canDownloadCsv,
  onDownloadCsv,
  onRevalidate,
  onReprocess,
}: DocumentHeaderProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Documents
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold text-slate-900">
              {document.originalFilename}
            </h1>
            <StatusBadge value={document.status} />
          </div>

          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            <span>Type: {document.documentType}</span>
            <span>Size: {formatBytes(document.fileSizeBytes)}</span>
            {document.extractionMethod && (
              <span>Method: {document.extractionMethod.replace(/_/g, ' ')}</span>
            )}
            <span>OCR Confidence: {formatPercent(document.ocrConfidence)}</span>
            {document.pageCount !== null && <span>Pages/Sheets: {document.pageCount}</span>}
            <span>Duration: {formatDurationMs(document.processingTimeMs)}</span>
            <span>Uploaded: {formatDateTime(document.createdAt)}</span>
          </div>

          {document.lastError && (
            <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              Last Error: {document.lastError}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDownloadCsv}
            disabled={isBusy || !canDownloadCsv}
            title={
              canDownloadCsv
                ? 'Download extracted data as CSV'
                : 'Available once extraction produces invoice or spreadsheet data'
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-teal-700" />
            Download CSV
          </button>

          <button
            type="button"
            onClick={onRevalidate}
            disabled={isBusy || document.status === 'PROCESSING'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4 text-teal-700" />
            Re-validate
          </button>

          <button
            type="button"
            onClick={onReprocess}
            disabled={isBusy || document.status === 'PROCESSING'}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${isBusy ? 'animate-spin' : ''}`} />
            Reprocess Pipeline
          </button>
        </div>
      </div>

      {(document.status === 'PENDING' || document.status === 'PROCESSING') && (
        <div className="mt-4">
          <div className="flex justify-between text-xs font-medium text-slate-600">
            <span>Processing document pipeline...</span>
            <span>{document.progressPercent}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-teal-600 transition-all"
              style={{ width: `${document.progressPercent}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
