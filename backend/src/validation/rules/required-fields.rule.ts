import { DocumentType, ValidationSeverity } from '@prisma/client';
import {
  VALIDATION_RULE_CODES,
  ValidationIssueDraft,
  ValidationRule,
  ValidationRuleContext,
} from '../validation.types';

const REQUIRED_ERROR_FIELDS: ReadonlyArray<{
  key: 'invoiceNumber' | 'supplierName' | 'total';
  label: string;
}> = [
  { key: 'invoiceNumber', label: 'Invoice number' },
  { key: 'supplierName', label: 'Supplier name' },
  { key: 'total', label: 'Total amount' },
];

export class RequiredFieldsRule implements ValidationRule {
  evaluate(context: ValidationRuleContext): ValidationIssueDraft[] {
    const isSpreadsheet = context.document.documentType === DocumentType.SPREADSHEET;

    if (context.invoices.length === 0) {
      if (isSpreadsheet) {
        return [];
      }
      return [
        {
          ruleCode: VALIDATION_RULE_CODES.NO_INVOICES_EXTRACTED,
          severity: ValidationSeverity.ERROR,
          message: 'No structured invoice data could be extracted from this document.',
        },
      ];
    }

    const issues: ValidationIssueDraft[] = [];
    for (const invoice of context.invoices) {
      for (const field of REQUIRED_ERROR_FIELDS) {
        if (invoice[field.key] === null || invoice[field.key] === '') {
          issues.push({
            extractedInvoiceId: invoice.id,
            ruleCode: VALIDATION_RULE_CODES.MISSING_REQUIRED_FIELD,
            fieldName: field.key,
            severity: ValidationSeverity.ERROR,
            message: `${field.label} is missing.`,
          });
        }
      }

      if (!isSpreadsheet && !invoice.invoiceDate && !invoice.rawInvoiceDate) {
        issues.push({
          extractedInvoiceId: invoice.id,
          ruleCode: VALIDATION_RULE_CODES.MISSING_REQUIRED_FIELD,
          fieldName: 'invoiceDate',
          severity: ValidationSeverity.ERROR,
          message: 'Invoice date is missing.',
        });
      }

      if (!isSpreadsheet && !invoice.currency) {
        issues.push({
          extractedInvoiceId: invoice.id,
          ruleCode: VALIDATION_RULE_CODES.MISSING_REQUIRED_FIELD,
          fieldName: 'currency',
          severity: ValidationSeverity.WARNING,
          message: 'Currency is missing or unspecified.',
        });
      }

      if (!isSpreadsheet) {
        issues.push(...this.collectLowConfidenceIssues(invoice.id, invoice.confidenceMap));
      }
    }

    return issues;
  }

  private collectLowConfidenceIssues(
    invoiceId: string,
    confidenceMap: unknown,
  ): ValidationIssueDraft[] {
    if (!confidenceMap || typeof confidenceMap !== 'object') {
      return [];
    }

    const uncertain = (confidenceMap as Record<string, unknown>).uncertainFields;
    if (!Array.isArray(uncertain)) {
      return [];
    }

    return uncertain
      .filter((field): field is string => typeof field === 'string' && field.trim().length > 0)
      .map((fieldName) => ({
        extractedInvoiceId: invoiceId,
        ruleCode: VALIDATION_RULE_CODES.LOW_CONFIDENCE_FIELD,
        fieldName,
        severity: ValidationSeverity.WARNING,
        message: `Field '${fieldName}' was flagged as uncertain during extraction.`,
      }));
  }
}
