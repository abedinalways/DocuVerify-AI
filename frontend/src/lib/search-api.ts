import {
  DocumentStatus,
  DocumentType,
  SearchMode,
  SearchResponse,
} from '@/types/document';
import { buildQueryString, requestJson } from './api-client';

export interface SearchQueryParams {
  q?: string;
  mode?: SearchMode;
  status?: DocumentStatus;
  documentType?: DocumentType;
  supplier?: string;
  invoiceNumber?: string;
  dateFrom?: string;
  dateTo?: string;
  minTotal?: number;
  maxTotal?: number;
  page?: number;
  limit?: number;
}

export function searchDocuments(params: SearchQueryParams): Promise<SearchResponse> {
  const query = buildQueryString({ ...params });
  return requestJson<SearchResponse>(`/search${query}`);
}
