import {
  CrossVerificationRecord,
  CrossVerifyType,
  PaginatedResponse,
} from '@/types/document';
import { buildQueryString, requestJson } from './api-client';

export function runCrossVerification(
  sourceDocumentId: string,
  targetDocumentId: string,
): Promise<CrossVerificationRecord> {
  return requestJson<CrossVerificationRecord>('/cross-verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sourceDocumentId, targetDocumentId }),
  });
}

export function fetchCrossVerifications(params: {
  documentId?: string;
  verificationType?: CrossVerifyType;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedResponse<CrossVerificationRecord>> {
  const query = buildQueryString(params);
  return requestJson<PaginatedResponse<CrossVerificationRecord>>(`/cross-verify${query}`);
}
