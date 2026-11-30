import { DocumentDetail, DocumentSummary, ExtractedInvoice, ParsedSheet } from '@/types/document';

const FORMULA_TRIGGER_RE = /^[=@\t\r]/;
const UNSAFE_FILENAME_RE = /[^a-zA-Z0-9_-]+/g;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  let text: string;
  if (typeof value === 'object') {
    text = JSON.stringify(value);
  } else {
    text = String(value);
  }

  if (typeof value === 'string' && FORMULA_TRIGGER_RE.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

export function toCsvString(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) =>
    headers.map((_, idx) => escapeCsvCell(row[idx])).join(','),
  );
  return [headerLine, ...dataLines].join('\r\n');
}

export function buildSafeCsvFilename(originalFilename: string, suffix: string): string {
  const baseName = originalFilename.replace(/\.[^/.]+$/, '');
  const cleanStem = baseName.replace(UNSAFE_FILENAME_RE, '-').replace(/^-+|-+$/g, '');
  const stem = cleanStem || 'document';
  return `${stem}-${suffix}.csv`;
}

function buildInvoiceRows(
  invoice: ExtractedInvoice,
  documentFilename: string,
  documentStatus: string,
): unknown[][] {
  const baseFields = [
    documentFilename,
    documentStatus,
    invoice.invoiceNumber ?? '',
    invoice.invoiceDate ?? '',
    invoice.rawInvoiceDate ?? '',
    invoice.supplierName ?? '',
    invoice.customerName ?? '',
    invoice.currency ?? '',
    invoice.subtotal,
    invoice.tax,
    invoice.total,
    invoice.isManuallyCorrected ? 'Yes' : 'No',
    invoice.correctedBy ?? '',
  ];

  const items = Array.isArray(invoice.lineItems) ? invoice.lineItems : [];
  if (items.length === 0) {
    return [[...baseFields, '', null, null, null]];
  }

  return items.map((item) => [
    ...baseFields,
    item.description ?? '',
    item.quantity,
    item.unitPrice,
    item.amount,
  ]);
}

const INVOICE_CSV_HEADERS = [
  'Document Filename',
  'Document Status',
  'Invoice Number',
  'Invoice Date',
  'Raw Invoice Date',
  'Supplier Name',
  'Customer Name',
  'Currency',
  'Subtotal',
  'Tax',
  'Total',
  'Manually Corrected',
  'Corrected By',
  'Line Item Description',
  'Line Item Quantity',
  'Line Item Unit Price',
  'Line Item Amount',
] as const;

export function buildInvoicesCsv(
  documentFilename: string,
  documentStatus: string,
  invoices: readonly ExtractedInvoice[],
): string {
  const rows = invoices.flatMap((invoice) =>
    buildInvoiceRows(invoice, documentFilename, documentStatus),
  );
  return toCsvString(INVOICE_CSV_HEADERS, rows);
}

export function buildSpreadsheetCsv(sheets: readonly ParsedSheet[]): string {
  if (sheets.length === 0) {
    return '';
  }

  const orderedColumns: string[] = [];
  const seen = new Set<string>();
  for (const sheet of sheets) {
    for (const col of sheet.columns) {
      if (!seen.has(col)) {
        seen.add(col);
        orderedColumns.push(col);
      }
    }
  }

  const headers = ['Sheet Name', ...orderedColumns];
  const rows: unknown[][] = [];

  for (const sheet of sheets) {
    for (const rowObj of sheet.rows) {
      rows.push([
        sheet.sheet_name,
        ...orderedColumns.map((col) => rowObj[col] ?? ''),
      ]);
    }
  }

  return toCsvString(headers, rows);
}

const SUMMARY_CSV_HEADERS = [
  'Filename',
  'Type',
  'Status',
  'Extraction Method',
  'OCR Confidence',
  'Pages',
  'Extracted Invoices',
  'Open Issues',
  'Processing Time (ms)',
  'Uploaded At',
] as const;

export function buildDocumentsSummaryCsv(
  documents: readonly DocumentSummary[],
): string {
  const rows = documents.map((doc) => [
    doc.originalFilename,
    doc.documentType,
    doc.status,
    doc.extractionMethod ?? '',
    doc.ocrConfidence !== null ? doc.ocrConfidence.toFixed(4) : '',
    doc.pageCount,
    doc.invoiceCount,
    doc.issueCount,
    doc.processingTimeMs,
    doc.createdAt,
  ]);
  return toCsvString(SUMMARY_CSV_HEADERS, rows);
}

export function canExportDocumentCsv(
  document: DocumentDetail,
  sheets: readonly ParsedSheet[] | null | undefined,
): boolean {
  if (document.status === 'PENDING' || document.status === 'PROCESSING') {
    return false;
  }
  return (
    document.extractedInvoices.length > 0 ||
    Boolean(sheets && sheets.some((s) => s.rows.length > 0))
  );
}

export function buildDocumentExportPayload(
  document: DocumentDetail,
  sheets: readonly ParsedSheet[] | null | undefined,
): { filename: string; content: string } | null {
  if (document.extractedInvoices.length > 0) {
    return {
      filename: buildSafeCsvFilename(document.originalFilename, 'extracted-invoices'),
      content: buildInvoicesCsv(
        document.originalFilename,
        document.status,
        document.extractedInvoices,
      ),
    };
  }

  if (sheets && sheets.length > 0) {
    return {
      filename: buildSafeCsvFilename(document.originalFilename, 'spreadsheet-rows'),
      content: buildSpreadsheetCsv(sheets),
    };
  }

  return null;
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob(['\uFEFF', csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  window.document.body.appendChild(anchor);
  anchor.click();
  window.document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
