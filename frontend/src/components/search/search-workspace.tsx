'use client';

import { StatusBadge } from '@/components/ui/status-badge';
import { extractErrorMessage } from '@/lib/api-client';
import { formatCurrency, formatDateTime, formatPercent } from '@/lib/formatters';
import { searchDocuments, SearchQueryParams } from '@/lib/search-api';
import {
  DocumentStatus,
  DocumentType,
  SearchMode,
  SearchResponse,
} from '@/types/document';
import {
  ArrowRight,
  Filter,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useState } from 'react';

interface SearchWorkspaceProps {
  initialResults: SearchResponse | null;
  initialError: string | null;
}

const MODES: Array<{ value: SearchMode; label: string; hint: string }> = [
  { value: 'hybrid', label: 'Hybrid (RRF)', hint: 'Combines keyword + vector meaning' },
  { value: 'semantic', label: 'Semantic AI', hint: 'Matches meaning via pgvector' },
  { value: 'keyword', label: 'Keyword', hint: 'Exact text & full-text match' },
];

export function SearchWorkspace({
  initialResults,
  initialError,
}: SearchWorkspaceProps) {
  const [query, setQuery] = useState(initialResults?.query ?? '');
  const [mode, setMode] = useState<SearchMode>(initialResults?.mode ?? 'hybrid');
  const [showFilters, setShowFilters] = useState(false);

  const [status, setStatus] = useState<DocumentStatus | ''>('');
  const [documentType, setDocumentType] = useState<DocumentType | ''>('');
  const [supplier, setSupplier] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minTotal, setMinTotal] = useState('');
  const [maxTotal, setMaxTotal] = useState('');

  const [results, setResults] = useState<SearchResponse | null>(initialResults);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const executeSearch = async (page = 1) => {
    setIsSearching(true);
    setErrorMessage(null);

    const params: SearchQueryParams = {
      q: query.trim() || undefined,
      mode,
      status: status || undefined,
      documentType: documentType || undefined,
      supplier: supplier.trim() || undefined,
      invoiceNumber: invoiceNumber.trim() || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      minTotal: minTotal ? Number(minTotal) : undefined,
      maxTotal: maxTotal ? Number(maxTotal) : undefined,
      page,
      limit: 15,
    };

    try {
      const response = await searchDocuments(params);
      setResults(response);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Search request failed.'));
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void executeSearch(1);
  };

  const clearFilters = () => {
    setStatus('');
    setDocumentType('');
    setSupplier('');
    setInvoiceNumber('');
    setDateFrom('');
    setDateTo('');
    setMinTotal('');
    setMaxTotal('');
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by meaning, supplier, invoice number, or item (e.g. 'breathing medical supplies')"
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Filter className="h-4 w-4" />
              Filters
            </button>

            <button
              type="submit"
              disabled={isSearching}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-teal-800 disabled:opacity-60"
            >
              {isSearching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Searching...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Search
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Mode:</span>
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => setMode(m.value)}
                title={m.hint}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  mode === m.value
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {showFilters && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Status</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as DocumentStatus | '')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="">All Statuses</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="NEEDS_REVIEW">Needs Review</option>
                    <option value="PROCESSING">Processing</option>
                    <option value="FAILED">Failed</option>
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Document Type</span>
                  <select
                    value={documentType}
                    onChange={(e) => setDocumentType(e.target.value as DocumentType | '')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="">All Types</option>
                    <option value="PDF">PDF</option>
                    <option value="IMAGE">Image</option>
                    <option value="SPREADSHEET">Spreadsheet</option>
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Supplier Name</span>
                  <input
                    type="text"
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    placeholder="e.g. CareGuide"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Invoice Number</span>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="e.g. INV-2026"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Date From</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Date To</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Min Total</span>
                  <input
                    type="number"
                    step="0.01"
                    value={minTotal}
                    onChange={(e) => setMinTotal(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Max Total</span>
                  <input
                    type="number"
                    step="0.01"
                    value={maxTotal}
                    onChange={(e) => setMaxTotal(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  />
                </label>
              </div>

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <RotateCcw className="h-3 w-3" />
                  Clear Filters
                </button>
              </div>
            </div>
          )}
        </form>
      </section>

      {errorMessage && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMessage}
        </div>
      )}

      {results?.warning && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          {results.warning}
        </div>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing {results?.items.length ?? 0} of {results?.pagination.total ?? 0}{' '}
            matching document(s) ({results?.mode.toUpperCase() ?? 'HYBRID'} mode)
          </span>
        </div>

        {!results || results.items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 shadow-xs">
            No matching documents found. Try adjusting your query or search mode.
          </div>
        ) : (
          <div className="space-y-3">
            {results.items.map((item) => (
              <div
                key={item.documentId}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-teal-300"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={`/documents/${item.documentId}`}
                        className="text-base font-semibold text-slate-900 hover:text-teal-700"
                      >
                        {item.originalFilename}
                      </Link>
                      <StatusBadge value={item.status} />
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {item.documentType}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                      <span>Uploaded: {formatDateTime(item.createdAt)}</span>
                      <span>OCR: {formatPercent(item.ocrConfidence)}</span>
                      {item.semanticScore > 0 && (
                        <span className="text-teal-700">
                          Semantic: {(item.semanticScore * 100).toFixed(1)}%
                        </span>
                      )}
                      {item.keywordScore > 0 && (
                        <span className="text-sky-700">
                          Keyword: {item.keywordScore.toFixed(2)}
                        </span>
                      )}
                      {item.issueCount > 0 && (
                        <span className="font-medium text-rose-600">
                          {item.issueCount} open issue(s)
                        </span>
                      )}
                    </div>
                  </div>

                  <Link
                    href={`/documents/${item.documentId}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    Inspect
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {item.matchedSnippet && (
                  <p className="mt-3 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                    {item.matchedSnippet}
                  </p>
                )}

                {item.invoices.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.invoices.map((inv) => (
                      <span
                        key={inv.id}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-xs text-slate-700"
                      >
                        <strong className="font-semibold">
                          {inv.invoiceNumber || 'No Invoice #'}
                        </strong>
                        {inv.supplierName && <span>· {inv.supplierName}</span>}
                        {inv.total !== null && (
                          <span className="font-medium text-teal-800">
                            · {formatCurrency(inv.total, inv.currency)}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {results && results.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 text-xs">
            <button
              type="button"
              disabled={results.pagination.page <= 1 || isSearching}
              onClick={() => void executeSearch(results.pagination.page - 1)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-slate-500">
              Page {results.pagination.page} of {results.pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={
                results.pagination.page >= results.pagination.totalPages || isSearching
              }
              onClick={() => void executeSearch(results.pagination.page + 1)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
