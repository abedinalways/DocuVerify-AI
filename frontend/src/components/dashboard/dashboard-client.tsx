'use client';

import { DocumentsTable } from '@/components/dashboard/documents-table';
import { StatsCards } from '@/components/dashboard/stats-cards';
import { UploadDropzone } from '@/components/dashboard/upload-dropzone';
import { fetchDocuments, fetchOverviewStats } from '@/lib/documents-api';
import { DocumentStatus, DocumentSummary, OverviewStats } from '@/types/document';
import { useCallback, useEffect, useRef, useState } from 'react';

const POLL_INTERVAL_MS = 2000;

interface DashboardClientProps {
  initialDocuments: DocumentSummary[];
  initialStats: OverviewStats | null;
  initialError: string | null;
}

export function DashboardClient({
  initialDocuments,
  initialStats,
  initialError,
}: DashboardClientProps) {
  const [documents, setDocuments] = useState<DocumentSummary[]>(initialDocuments);
  const [stats, setStats] = useState<OverviewStats | null>(initialStats);
  const [activeStatus, setActiveStatus] = useState<DocumentStatus | 'ALL'>('ALL');
  const [loadError, setLoadError] = useState<string | null>(initialError);
  const isInitialRender = useRef(true);

  const refreshDashboard = useCallback(async (statusFilter: DocumentStatus | 'ALL') => {
    try {
      const [docsRes, statsRes] = await Promise.all([
        fetchDocuments({
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          limit: 30,
        }),
        fetchOverviewStats(),
      ]);
      setDocuments(docsRes.items);
      setStats(statsRes);
      setLoadError(null);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : 'Unable to reach backend API.',
      );
    }
  }, []);

  useEffect(() => {
    if (isInitialRender.current) {
      isInitialRender.current = false;
      return;
    }
    void refreshDashboard(activeStatus);
  }, [activeStatus, refreshDashboard]);

  useEffect(() => {
    const hasActiveJobs = documents.some(
      (doc) => doc.status === 'PENDING' || doc.status === 'PROCESSING',
    );
    if (!hasActiveJobs) {
      return;
    }

    const timer = setInterval(() => {
      void refreshDashboard(activeStatus);
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [documents, activeStatus, refreshDashboard]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Document Processing Overview
        </h1>
        <p className="text-sm text-slate-500">
          Upload invoices, receipts, and spreadsheets for automated extraction, validation, and cross-verification.
        </p>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {loadError}
        </div>
      )}

      <StatsCards stats={stats} />
      <UploadDropzone onUploadComplete={() => void refreshDashboard(activeStatus)} />
      <DocumentsTable
        documents={documents}
        activeStatus={activeStatus}
        onStatusChange={setActiveStatus}
        onReprocessTriggered={() => void refreshDashboard(activeStatus)}
      />
    </div>
  );
}
