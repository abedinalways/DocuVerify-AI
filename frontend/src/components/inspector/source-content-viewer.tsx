'use client';

import { StatusBadge } from '@/components/ui/status-badge';
import { formatDateTime, formatDurationMs, formatPercent } from '@/lib/formatters';
import {
  DocumentContentResponse,
  ProcessingLog,
  ValidationStatus,
} from '@/types/document';
import { AlertCircle, FileText, History, Table2 } from 'lucide-react';
import { useState } from 'react';

interface SourceContentViewerProps {
  content: DocumentContentResponse | null;
  logs: ProcessingLog[];
  warnings: string[];
}

type ViewerTab = 'text' | 'sheets' | 'logs';

export function SourceContentViewer({
  content,
  logs,
  warnings,
}: SourceContentViewerProps) {
  const hasSheets = Boolean(content?.sheets && content.sheets.length > 0);
  const [activeTab, setActiveTab] = useState<ViewerTab>(hasSheets ? 'sheets' : 'text');
  const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);

  const sheets = content?.sheets ?? [];
  const activeSheet = sheets[selectedSheetIdx] ?? sheets[0];

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('text')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              activeTab === 'text'
                ? 'bg-teal-50 text-teal-800'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Extracted Text
          </button>

          {hasSheets && (
            <button
              type="button"
              onClick={() => setActiveTab('sheets')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                activeTab === 'sheets'
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Spreadsheets ({sheets.length})
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              activeTab === 'logs'
                ? 'bg-teal-50 text-teal-800'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            History ({logs.length})
          </button>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="border-b border-amber-200 bg-amber-50/70 px-5 py-3">
          <div className="flex items-start gap-2 text-xs text-amber-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <ul className="space-y-0.5">
              {warnings.map((warning, idx) => (
                <li key={idx}>{warning}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="max-h-[680px] overflow-y-auto p-5">
        {activeTab === 'text' && (
          <div className="space-y-4">
            {content?.pages && content.pages.length > 0 ? (
              content.pages.map((page) => (
                <div
                  key={page.page_number}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">
                      Page {page.page_number}
                    </span>
                    <span>
                      {page.method.toUpperCase()} · Conf {formatPercent(page.confidence)}
                    </span>
                  </div>
                  <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800">
                    {page.text || '(No text extracted on this page)'}
                  </pre>
                </div>
              ))
            ) : (
              <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
                {content?.rawText || 'No extracted text available yet.'}
              </pre>
            )}
          </div>
        )}

        {activeTab === 'sheets' && activeSheet && (
          <div className="space-y-4">
            {sheets.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {sheets.map((sheet, idx) => (
                  <button
                    key={sheet.sheet_name}
                    type="button"
                    onClick={() => setSelectedSheetIdx(idx)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                      idx === selectedSheetIdx
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {sheet.sheet_name} ({sheet.row_count})
                  </button>
                ))}
              </div>
            )}

            {activeSheet.rows.length === 0 ? (
              <p className="text-sm text-slate-500">This sheet contains no rows.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                    <tr>
                      {activeSheet.columns.map((col) => (
                        <th key={col} className="whitespace-nowrap px-3 py-2">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {activeSheet.rows.slice(0, 100).map((row, rowIdx) => (
                      <tr key={rowIdx}>
                        {activeSheet.columns.map((col) => (
                          <td
                            key={col}
                            className="whitespace-nowrap px-3 py-2 text-slate-700"
                          >
                            {row[col] !== null && row[col] !== undefined
                              ? String(row[col])
                              : '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="space-y-2.5">
            {logs.length === 0 ? (
              <p className="text-sm text-slate-500">No processing logs recorded.</p>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800">
                        {log.stage.replace(/_/g, ' ')}
                      </span>
                      <StatusBadge value={log.status as ValidationStatus} />
                    </div>
                    {log.message && (
                      <p className="mt-1 text-slate-600">{log.message}</p>
                    )}
                  </div>
                  <div className="shrink-0 text-right text-slate-400">
                    <div>{formatDateTime(log.createdAt)}</div>
                    {log.durationMs !== null && (
                      <div>{formatDurationMs(log.durationMs)}</div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
