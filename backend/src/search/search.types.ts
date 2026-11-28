export enum SearchMode {
  KEYWORD = 'keyword',
  SEMANTIC = 'semantic',
  HYBRID = 'hybrid',
}

export interface SearchInvoicePreview {
  id: string;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  supplierName: string | null;
  customerName: string | null;
  currency: string | null;
  total: number | null;
}

export interface SearchResultItem {
  documentId: string;
  originalFilename: string;
  documentType: string;
  status: string;
  ocrConfidence: number | null;
  pageCount: number | null;
  createdAt: string;
  processedAt: string | null;
  score: number;
  keywordScore: number;
  semanticScore: number;
  matchedSnippet: string | null;
  issueCount: number;
  invoices: SearchInvoicePreview[];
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
