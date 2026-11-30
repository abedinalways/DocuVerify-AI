'use client';

import { extractErrorMessage } from '@/lib/api-client';
import {
  buildDocumentExportPayload,
  canExportDocumentCsv,
  triggerCsvDownload,
} from '@/lib/csv-export';
import {
  fetchDocumentById,
  fetchDocumentContent,
  reprocessDocument,
} from '@/lib/documents-api';
import { triggerRevalidation } from '@/lib/validation-api';
import { DocumentContentResponse, DocumentDetail } from '@/types/document';
import { useCallback, useEffect, useState } from 'react';
import { DocumentHeader } from './document-header';
import { InvoiceCorrectionForm } from './invoice-correction-form';
import { SourceContentViewer } from './source-content-viewer';
import { ValidationPanel } from './validation-panel';

interface DocumentInspectorClientProps {
  initialDocument: DocumentDetail;
  initialContent: DocumentContentResponse | null;
}

const POLL_INTERVAL_MS = 2000;

export function DocumentInspectorClient({
  initialDocument,
  initialContent,
}: DocumentInspectorClientProps) {
  const [doc, setDoc] = useState<DocumentDetail>(initialDocument);
  const [content, setContent] = useState<DocumentContentResponse | null>(initialContent);
  const [isBusy, setIsBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const reloadAll = useCallback(async () => {
    try {
      const [nextDoc, nextContent] = await Promise.all([
        fetchDocumentById(doc.id),
        fetchDocumentContent(doc.id),
      ]);
      setDoc(nextDoc);
      setContent(nextContent);
      setActionError(null);
    } catch (error) {
      setActionError(extractErrorMessage(error, 'Failed to refresh document.'));
    }
  }, [doc.id]);

  useEffect(() => {
    if (doc.status !== 'PENDING' && doc.status !== 'PROCESSING') {
      return;
    }

    const timer = setInterval(() => {
      void reloadAll();
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [doc.status, reloadAll]);

  const handleRevalidate = async () => {
    setIsBusy(true);
    setActionError(null);
    try {
      await triggerRevalidation(doc.id);
      await reloadAll();
    } catch (error) {
      setActionError(extractErrorMessage(error, 'Re-validation failed.'));
    } finally {
      setIsBusy(false);
    }
  };

  const handleReprocess = async () => {
    setIsBusy(true);
    setActionError(null);
    try {
      await reprocessDocument(doc.id);
      await reloadAll();
    } catch (error) {
      setActionError(extractErrorMessage(error, 'Reprocess request failed.'));
    } finally {
      setIsBusy(false);
    }
  };

  const canDownloadCsv = canExportDocumentCsv(doc, content?.sheets);

  const handleDownloadCsv = () => {
    const payload = buildDocumentExportPayload(doc, content?.sheets);
    if (!payload) {
      return;
    }
    triggerCsvDownload(payload.filename, payload.content);
  };

  return (
    <div className="space-y-6">
      <DocumentHeader
        document={doc}
        isBusy={isBusy}
        canDownloadCsv={canDownloadCsv}
        onDownloadCsv={handleDownloadCsv}
        onRevalidate={() => void handleRevalidate()}
        onReprocess={() => void handleReprocess()}
      />

      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-5">
          <ValidationPanel
            issues={doc.validationIssues}
            onUpdated={() => void reloadAll()}
          />
          <SourceContentViewer
            content={content}
            logs={doc.processingLogs}
            warnings={doc.warnings}
          />
        </div>

        <div className="lg:col-span-7">
          <InvoiceCorrectionForm
            documentId={doc.id}
            invoices={doc.extractedInvoices}
            onSaved={() => void reloadAll()}
            onDownloadCsv={canDownloadCsv ? handleDownloadCsv : undefined}
          />
        </div>
      </div>
    </div>
  );
}
