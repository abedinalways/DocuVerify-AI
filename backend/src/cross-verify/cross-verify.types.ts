import { CrossVerifyStatus, CrossVerifyType } from '@prisma/client';

export type DiscrepancyStatus =
  | 'MATCHED'
  | 'MISMATCH'
  | 'MISSING_IN_TARGET'
  | 'MISSING_IN_SOURCE';

export interface NormalizedComparisonRecord {
  invoiceNumber: string | null;
  supplierName: string | null;
  customerName: string | null;
  invoiceDate: string | null;
  currency: string | null;
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  sourceLabel: string;
}

export interface CrossVerifyDiscrepancy {
  invoiceNumber: string | null;
  field: string;
  sourceValue: string | number | null;
  targetValue: string | number | null;
  difference: number | null;
  status: DiscrepancyStatus;
  message: string;
}

export interface CrossVerifyEvaluationResult {
  verificationType: CrossVerifyType;
  status: CrossVerifyStatus;
  matchScore: number;
  summary: string;
  discrepancies: CrossVerifyDiscrepancy[];
}
