export type DocumentStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'NEEDS_REVIEW';

export type DocumentType = 'PDF' | 'IMAGE' | 'SPREADSHEET';

export type ExtractionMethod =
  | 'DIGITAL_TEXT'
  | 'OCR'
  | 'HYBRID'
  | 'SPREADSHEET_PARSER';

export type ValidationSeverity = 'INFO' | 'WARNING' | 'ERROR';
export type ValidationStatus = 'OPEN' | 'RESOLVED' | 'IGNORED';
export type CrossVerifyType = 'PDF_TO_PDF' | 'PDF_TO_EXCEL';
export type CrossVerifyStatus = 'MATCHED' | 'PARTIAL_MATCH' | 'MISMATCH' | 'ERROR';
export type SearchMode = 'keyword' | 'semantic' | 'hybrid';

export interface LineItem {
  description: string | null;
  quantity: number | null;
  unitPrice: number | null;
  amount: number | null;
  uncertain?: boolean;
}

export interface ExtractedInvoice {
  id: string;
  documentId: string;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  rawInvoiceDate: string | null;
  supplierName: string | null;
  customerName: string | null;
  currency: string | null;
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  lineItems: LineItem[];
  confidenceMap: Record<string, unknown>;
  isManuallyCorrected: boolean;
  correctedBy: string | null;
  correctedAt: string | null;
  sourcePageStart: number | null;
  sourcePageEnd: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ValidationIssue {
  id: string;
  documentId: string;
  extractedInvoiceId: string | null;
  ruleCode: string;
  fieldName: string | null;
  severity: ValidationSeverity;
  status: ValidationStatus;
  expectedValue: string | null;
  actualValue: string | null;
  message: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ProcessingLog {
  id: string;
  documentId: string;
  stage: string;
  status: string;
  attempt: number;
  durationMs: number | null;
  message: string | null;
  createdAt: string;
}

export interface DocumentSummary {
  id: string;
  originalFilename: string;
  mimeType: string;
  fileExtension: string;
  documentType: DocumentType;
  fileSizeBytes: number;
  sha256Hash: string | null;
  status: DocumentStatus;
  progressPercent: number;
  pageCount: number | null;
  processedPages: number;
  extractionMethod: ExtractionMethod | null;
  ocrConfidence: number | null;
  processingTimeMs: number | null;
  lastError: string | null;
  warnings: string[];
  invoiceCount: number;
  issueCount: number;
  createdAt: string;
  updatedAt: string;
  processedAt: string | null;
}

export interface DocumentDetail extends DocumentSummary {
  hasContent: boolean;
  extractedInvoices: ExtractedInvoice[];
  validationIssues: ValidationIssue[];
  processingLogs: ProcessingLog[];
}

export interface ParsedPage {
  page_number: number;
  method: 'digital_text' | 'ocr';
  confidence: number;
  text: string;
}

export interface ParsedSheet {
  sheet_name: string;
  row_count: number;
  columns: string[];
  rows: Record<string, unknown>[];
}

export interface DocumentContentResponse {
  documentId: string;
  status: DocumentStatus;
  rawText: string;
  pages: ParsedPage[] | null;
  sheets: ParsedSheet[] | null;
}

export interface UploadResponse {
  totalReceived: number;
  acceptedCount: number;
  rejectedCount: number;
  documents: DocumentSummary[];
  rejected: Array<{ filename: string; reason: string }>;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface OverviewStats {
  totalDocuments: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  totalExtractedInvoices: number;
  openValidationIssues: number;
  crossVerificationsCount: number;
  avgProcessingTimeMs: number | null;
}

export interface HealthReport {
  status: 'ok' | 'degraded';
  services: {
    postgres: 'up' | 'down';
    redis: 'up' | 'down';
    docProcessor: 'up' | 'down';
  };
  timestamp: string;
}

export interface CrossVerifyDiscrepancy {
  invoiceNumber: string | null;
  field: string;
  sourceValue: string | number | null;
  targetValue: string | number | null;
  difference: number | null;
  status: 'MATCHED' | 'MISMATCH' | 'MISSING_IN_TARGET' | 'MISSING_IN_SOURCE';
  message: string;
}

export interface CrossVerificationRecord {
  id: string;
  sourceDocumentId: string;
  targetDocumentId: string;
  verificationType: CrossVerifyType;
  status: CrossVerifyStatus;
  matchScore: number | null;
  summary: string | null;
  discrepancies: CrossVerifyDiscrepancy[];
  createdAt: string;
  sourceDocument?: {
    id: string;
    originalFilename: string;
    documentType: DocumentType;
  };
  targetDocument?: {
    id: string;
    originalFilename: string;
    documentType: DocumentType;
  };
}

export interface SearchResultItem {
  documentId: string;
  originalFilename: string;
  documentType: DocumentType;
  status: DocumentStatus;
  ocrConfidence: number | null;
  pageCount: number | null;
  createdAt: string;
  processedAt: string | null;
  score: number;
  keywordScore: number;
  semanticScore: number;
  matchedSnippet: string | null;
  issueCount: number;
  invoices: Array<{
    id: string;
    invoiceNumber: string | null;
    invoiceDate: string | null;
    supplierName: string | null;
    customerName: string | null;
    currency: string | null;
    total: number | null;
  }>;
}

export interface SearchResponse {
  mode: SearchMode;
  query: string;
  warning?: string;
  items: SearchResultItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
