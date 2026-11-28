import {
  ExtractedInvoice,
  LineItem,
  ValidationIssue,
  ValidationStatus,
} from '@/types/document';
import { requestJson } from './api-client';

export interface CorrectInvoiceInput {
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  supplierName?: string | null;
  customerName?: string | null;
  currency?: string | null;
  subtotal?: number | null;
  tax?: number | null;
  total?: number | null;
  lineItems?: LineItem[];
  correctedBy?: string;
  reason?: string;
}

export interface CorrectInvoiceResponse {
  invoice: ExtractedInvoice;
  correctionsCount: number;
  validation: {
    documentId: string;
    status: string;
    totalIssues: number;
    errorCount: number;
    warningCount: number;
    issues: ValidationIssue[];
  };
}

export function correctInvoice(
  documentId: string,
  invoiceId: string,
  payload: CorrectInvoiceInput,
): Promise<CorrectInvoiceResponse> {
  return requestJson<CorrectInvoiceResponse>(
    `/documents/${documentId}/invoices/${invoiceId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
}

export function resolveValidationIssue(
  issueId: string,
  status: ValidationStatus,
): Promise<{
  issue: ValidationIssue;
  documentStatus: string;
  openIssuesCount: number;
}> {
  return requestJson(`/validation-issues/${issueId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
}

export function triggerRevalidation(documentId: string) {
  return requestJson<CorrectInvoiceResponse['validation']>(
    `/documents/${documentId}/validate`,
    { method: 'POST' },
  );
}
