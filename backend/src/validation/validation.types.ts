import { Document, ExtractedInvoice, ValidationSeverity } from '@prisma/client';

export const VALIDATION_RULE_CODES = {
  NO_INVOICES_EXTRACTED: 'NO_INVOICES_EXTRACTED',
  MISSING_REQUIRED_FIELD: 'MISSING_REQUIRED_FIELD',
  LOW_CONFIDENCE_FIELD: 'LOW_CONFIDENCE_FIELD',
  INVALID_NUMERIC_VALUE: 'INVALID_NUMERIC_VALUE',
  INVALID_DATE_VALUE: 'INVALID_DATE_VALUE',
  LINE_ITEM_MATH_MISMATCH: 'LINE_ITEM_MATH_MISMATCH',
  SUBTOTAL_LINE_ITEMS_MISMATCH: 'SUBTOTAL_LINE_ITEMS_MISMATCH',
  TOTAL_MATH_MISMATCH: 'TOTAL_MATH_MISMATCH',
  DUPLICATE_FILE_CONTENT: 'DUPLICATE_FILE_CONTENT',
  DUPLICATE_INVOICE_NUMBER: 'DUPLICATE_INVOICE_NUMBER',
} as const;

export const NUMERIC_TOLERANCE = 0.02;

export interface ParsedLineItem {
  description: string | null;
  quantity: number | null;
  unitPrice: number | null;
  amount: number | null;
  uncertain?: boolean;
}

export interface DuplicateFileReference {
  id: string;
  originalFilename: string;
}

export interface DuplicateInvoiceReference {
  id: string;
  documentId: string;
  invoiceNumber: string | null;
  supplierName: string | null;
  document: {
    originalFilename: string;
  };
}

export interface ValidationIssueDraft {
  extractedInvoiceId?: string;
  ruleCode: string;
  fieldName?: string;
  severity: ValidationSeverity;
  expectedValue?: string;
  actualValue?: string;
  message: string;
}

export interface ValidationRuleContext {
  document: Document;
  invoices: ExtractedInvoice[];
  duplicateFile: DuplicateFileReference | null;
  duplicateInvoicesById: Map<string, DuplicateInvoiceReference[]>;
}

export interface ValidationRule {
  evaluate(context: ValidationRuleContext): ValidationIssueDraft[];
}

export function decimalToFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function parseLineItems(raw: unknown): ParsedLineItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      description: typeof item.description === 'string' ? item.description : null,
      quantity: decimalToFiniteNumber(item.quantity),
      unitPrice: decimalToFiniteNumber(item.unitPrice),
      amount: decimalToFiniteNumber(item.amount),
      uncertain: Boolean(item.uncertain),
    }));
}
