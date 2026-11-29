import {
  DocumentContentResponse,
  DocumentDetail,
  DocumentStatus,
  DocumentSummary,
  DocumentType,
  HealthReport,
  OverviewStats,
  PaginatedResponse,
  UploadResponse,
} from '@/types/document';
import { buildQueryString, requestJson } from './api-client';

export interface ListDocumentsParams {
  status?: DocumentStatus;
  documentType?: DocumentType;
  search?: string;
  page?: number;
  limit?: number;
}

export function fetchHealth(): Promise<HealthReport> {
  return requestJson<HealthReport>('/health');
}

export function fetchOverviewStats(): Promise<OverviewStats> {
  return requestJson<OverviewStats>('/search/stats');
}

export function uploadDocuments(files: File[]): Promise<UploadResponse> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  return requestJson<UploadResponse>('/documents/upload', {
    method: 'POST',
    body: formData,
  });
}

export function fetchDocuments(
  params: ListDocumentsParams = {},
): Promise<PaginatedResponse<DocumentSummary>> {
  const query = buildQueryString({
    status: params.status,
    documentType: params.documentType,
    search: params.search,
    page: params.page ?? 1,
    limit: params.limit ?? 20,
  });
  return requestJson<PaginatedResponse<DocumentSummary>>(`/documents${query}`);
}

export function fetchDocumentById(id: string): Promise<DocumentDetail> {
  return requestJson<DocumentDetail>(`/documents/${id}`);
}

export function fetchDocumentContent(id: string): Promise<DocumentContentResponse> {
  return requestJson<DocumentContentResponse>(`/documents/${id}/content`);
}

export function reprocessDocument(id: string): Promise<DocumentSummary> {
  return requestJson<DocumentSummary>(`/documents/${id}/reprocess`, {
    method: 'POST',
  });
}
