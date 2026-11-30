'use client';

import { extractErrorMessage } from '@/lib/api-client';
import { correctInvoice } from '@/lib/validation-api';
import { ExtractedInvoice, LineItem } from '@/types/document';
import { CheckCircle2, Download, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';

interface InvoiceCorrectionFormProps {
  documentId: string;
  invoices: ExtractedInvoice[];
  onSaved: () => void;
  onDownloadCsv?: () => void;
}

function toNumberOrNull(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function toStringOrNull(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function InvoiceCorrectionForm({
  documentId,
  invoices,
  onSaved,
  onDownloadCsv,
}: InvoiceCorrectionFormProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const activeInvoice = invoices[selectedIdx] ?? invoices[0];

  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [currency, setCurrency] = useState('');
  const [subtotal, setSubtotal] = useState('');
  const [tax, setTax] = useState('');
  const [total, setTotal] = useState('');
  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  const [correctedBy, setCorrectedBy] = useState('');
  const [reason, setReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const previousInvoiceIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeInvoice) {
      return;
    }
    setInvoiceNumber(activeInvoice.invoiceNumber ?? '');
    setInvoiceDate(activeInvoice.invoiceDate ?? '');
    setSupplierName(activeInvoice.supplierName ?? '');
    setCustomerName(activeInvoice.customerName ?? '');
    setCurrency(activeInvoice.currency ?? '');
    setSubtotal(activeInvoice.subtotal !== null ? String(activeInvoice.subtotal) : '');
    setTax(activeInvoice.tax !== null ? String(activeInvoice.tax) : '');
    setTotal(activeInvoice.total !== null ? String(activeInvoice.total) : '');
    setLineItems(
      Array.isArray(activeInvoice.lineItems) ? activeInvoice.lineItems : [],
    );

    if (previousInvoiceIdRef.current !== activeInvoice.id) {
      setSaveMessage(null);
      setErrorMessage(null);
      previousInvoiceIdRef.current = activeInvoice.id;
    }
  }, [activeInvoice]);

  if (!activeInvoice) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-xs">
        No structured invoices have been extracted for this document yet.
      </section>
    );
  }

  const uncertainFields = Array.isArray(activeInvoice.confidenceMap?.uncertainFields)
    ? (activeInvoice.confidenceMap.uncertainFields as string[])
    : [];

  const lineItemsSum = lineItems.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const parsedSubtotal = toNumberOrNull(subtotal);
  const parsedTax = toNumberOrNull(tax);
  const parsedTotal = toNumberOrNull(total);
  const expectedTotal =
    parsedSubtotal !== null ? parsedSubtotal + (parsedTax ?? 0) : null;

  const updateLineItem = (
    idx: number,
    key: keyof LineItem,
    rawValue: string,
  ) => {
    setLineItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) {
          return item;
        }
        if (key === 'description') {
          return { ...item, description: toStringOrNull(rawValue) };
        }
        return { ...item, [key]: toNumberOrNull(rawValue), uncertain: false };
      }),
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setErrorMessage(null);
    setSaveMessage(null);

    try {
      const response = await correctInvoice(documentId, activeInvoice.id, {
        invoiceNumber: toStringOrNull(invoiceNumber),
        invoiceDate: toStringOrNull(invoiceDate),
        supplierName: toStringOrNull(supplierName),
        customerName: toStringOrNull(customerName),
        currency: toStringOrNull(currency),
        subtotal: parsedSubtotal,
        tax: parsedTax,
        total: parsedTotal,
        lineItems,
        correctedBy: toStringOrNull(correctedBy) ?? undefined,
        reason: toStringOrNull(reason) ?? undefined,
      });

      setSaveMessage(
        `Saved ${response.correctionsCount} update(s). Validation status: ${response.validation.status.replace(/_/g, ' ')}.`,
      );
      setReason('');
      onSaved();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to save corrections.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Extracted Invoice Data & Manual Correction
          </h2>
          <p className="text-xs text-slate-500">
            Edit any field below and save to automatically re-run validation rules.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {uncertainFields.length > 0 && (
            <span
              title={`Uncertain fields: ${uncertainFields.join(', ')}`}
              className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800"
            >
              Uncertain: {uncertainFields.join(', ')}
            </span>
          )}
          {activeInvoice.isManuallyCorrected && (
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Manually Corrected
            </span>
          )}
        </div>
      </div>

      {invoices.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {invoices.map((inv, idx) => (
            <button
              key={inv.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                idx === selectedIdx
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {inv.invoiceNumber || `Invoice #${idx + 1}`}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="font-medium text-slate-700">Invoice Number</span>
            <input
              type="text"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Invoice Date (YYYY-MM-DD)</span>
            <input
              type="text"
              placeholder="2026-11-29"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Supplier Name</span>
            <input
              type="text"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Customer Name</span>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="block text-xs">
            <span className="font-medium text-slate-700">Currency</span>
            <input
              type="text"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Subtotal</span>
            <input
              type="number"
              step="0.01"
              value={subtotal}
              onChange={(e) => setSubtotal(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Tax</span>
            <input
              type="number"
              step="0.01"
              value={tax}
              onChange={(e) => setTax(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700">Total</span>
            <input
              type="number"
              step="0.01"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </label>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600">
          <div className="flex flex-wrap justify-between gap-2">
            <span>
              Line Items Sum:{' '}
              <strong className="text-slate-900">{lineItemsSum.toFixed(2)}</strong>
            </span>
            <span>
              Subtotal + Tax:{' '}
              <strong className="text-slate-900">
                {expectedTotal !== null ? expectedTotal.toFixed(2) : '—'}
              </strong>
            </span>
            <span>
              Entered Total:{' '}
              <strong className="text-slate-900">
                {parsedTotal !== null ? parsedTotal.toFixed(2) : '—'}
              </strong>
            </span>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Line Items ({lineItems.length})
            </span>
            <button
              type="button"
              onClick={() =>
                setLineItems((prev) => [
                  ...prev,
                  { description: '', quantity: 1, unitPrice: 0, amount: 0 },
                ])
              }
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Row
            </button>
          </div>

          {lineItems.length > 0 && (
            <div className="space-y-2">
              {lineItems.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/50 p-2"
                >
                  <input
                    type="text"
                    placeholder="Description"
                    value={item.description ?? ''}
                    onChange={(e) => updateLineItem(idx, 'description', e.target.value)}
                    className="col-span-12 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-5"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Qty"
                    value={item.quantity ?? ''}
                    onChange={(e) => updateLineItem(idx, 'quantity', e.target.value)}
                    className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Price"
                    value={item.unitPrice ?? ''}
                    onChange={(e) => updateLineItem(idx, 'unitPrice', e.target.value)}
                    className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Amount"
                    value={item.amount ?? ''}
                    onChange={(e) => updateLineItem(idx, 'amount', e.target.value)}
                    className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                  />
                  <button
                    type="button"
                    aria-label={`Remove line item ${idx + 1}`}
                    onClick={() =>
                      setLineItems((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 flex justify-center rounded p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="font-medium text-slate-700">Reviewer Name (optional)</span>
            <input
              type="text"
              placeholder="e.g. Finance Reviewer"
              value={correctedBy}
              onChange={(e) => setCorrectedBy(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium text-slate-700">Correction Reason (optional)</span>
            <input
              type="text"
              placeholder="e.g. Fixed OCR digit misread"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </label>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onDownloadCsv}
              disabled={isSaving || !onDownloadCsv}
              title="Download verified invoice data as CSV"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-teal-700" />
              Download CSV
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-w-[180px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-teal-800 disabled:opacity-60"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Save & Re-validate
                </>
              )}
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700"
            >
              {errorMessage}
            </div>
          )}

          {saveMessage && (
            <div
              role="status"
              className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800"
            >
              {saveMessage}
            </div>
          )}
        </div>
      </form>
    </section>
  );
}
