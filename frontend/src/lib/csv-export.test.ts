import { DocumentSummary, ExtractedInvoice, ParsedSheet } from '@/types/document';
import { describe, expect, it } from 'vitest';
import {
  buildDocumentsSummaryCsv,
  buildInvoicesCsv,
  buildSafeCsvFilename,
  buildSpreadsheetCsv,
  escapeCsvCell,
  toCsvString,
} from './csv-export';

describe('csv-export', () => {
  it('escapes commas, quotes, newlines, and string formula prefixes', () => {
    expect(escapeCsvCell('Acme, "Inc"')).toBe('"Acme, ""Inc"""');
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell(-42.5)).toBe('-42.5');
    expect(escapeCsvCell(null)).toBe('');
  });

  it('builds structured CSV rows from extracted invoices and line items', () => {
    const invoices: ExtractedInvoice[] = [
      {
        id: 'inv-1',
        documentId: 'doc-1',
        invoiceNumber: 'INV-1001',
        invoiceDate: '2026-11-29',
        rawInvoiceDate: 'Nov 29, 2026',
        supplierName: 'Care Supply, LLC',
        customerName: 'Cottage Home Care',
        currency: 'USD',
        subtotal: 200,
        tax: 20,
        total: 220,
        lineItems: [
          { description: 'Oxygen Mask', quantity: 2, unitPrice: 50, amount: 100 },
          { description: 'Sanitizer', quantity: 4, unitPrice: 25, amount: 100 },
        ],
        confidenceMap: {},
        isManuallyCorrected: true,
        correctedBy: 'Finance Reviewer',
        correctedAt: '2026-11-29T12:00:00Z',
        sourcePageStart: 1,
        sourcePageEnd: 1,
        createdAt: '2026-11-29T11:00:00Z',
        updatedAt: '2026-11-29T12:00:00Z',
      },
    ];

    const csv = buildInvoicesCsv('invoice_01.pdf', 'COMPLETED', invoices);
    const lines = csv.split('\r\n');

    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('Invoice Number,Invoice Date');
    expect(lines[1]).toContain('INV-1001,2026-11-29,"Nov 29, 2026","Care Supply, LLC"');
    expect(lines[1]).toContain('Oxygen Mask,2,50,100');
    expect(lines[2]).toContain('Sanitizer,4,25,100');
  });

  it('builds CSV from parsed spreadsheet sheets across unioned columns', () => {
    const sheets: ParsedSheet[] = [
      {
        sheet_name: 'Invoices',
        row_count: 1,
        columns: ['Invoice', 'Total'],
        rows: [{ Invoice: 'INV-1', Total: 220 }],
      },
      {
        sheet_name: 'Notes',
        row_count: 1,
        columns: ['Invoice', 'Remark'],
        rows: [{ Invoice: 'INV-2', Remark: 'Verified' }],
      },
    ];

    const csv = buildSpreadsheetCsv(sheets);
    expect(csv).toBe(
      toCsvString(
        ['Sheet Name', 'Invoice', 'Total', 'Remark'],
        [
          ['Invoices', 'INV-1', 220, ''],
          ['Notes', 'INV-2', '', 'Verified'],
        ],
      ),
    );
  });

  it('formats dashboard document summaries and safe CSV filenames', () => {
    const summary: DocumentSummary = {
      id: 'd1',
      originalFilename: '02 invoice (final).pdf',
      mimeType: 'application/pdf',
      fileExtension: '.pdf',
      documentType: 'PDF',
      fileSizeBytes: 1024,
      sha256Hash: null,
      status: 'NEEDS_REVIEW',
      progressPercent: 100,
      pageCount: 2,
      processedPages: 2,
      extractionMethod: 'HYBRID',
      ocrConfidence: 0.955,
      processingTimeMs: 1850,
      lastError: null,
      warnings: [],
      invoiceCount: 1,
      issueCount: 1,
      createdAt: '2026-11-29T10:00:00Z',
      updatedAt: '2026-11-29T10:01:00Z',
      processedAt: '2026-11-29T10:01:00Z',
    };

    expect(buildSafeCsvFilename(summary.originalFilename, 'extracted-invoices')).toBe(
      '02-invoice-final-extracted-invoices.csv',
    );
    const csv = buildDocumentsSummaryCsv([summary]);
    expect(csv).toContain('02 invoice (final).pdf,PDF,NEEDS_REVIEW,HYBRID,0.9550,2,1,1,1850');
  });
});
