import { ValidationSeverity } from '@prisma/client';
import {
  VALIDATION_RULE_CODES,
  ValidationIssueDraft,
  ValidationRule,
  ValidationRuleContext,
} from '../validation.types';

export class DuplicateDetectionRule implements ValidationRule {
  evaluate(context: ValidationRuleContext): ValidationIssueDraft[] {
    const issues: ValidationIssueDraft[] = [];

    if (context.duplicateFile) {
      issues.push({
        ruleCode: VALIDATION_RULE_CODES.DUPLICATE_FILE_CONTENT,
        fieldName: 'sha256Hash',
        severity: ValidationSeverity.WARNING,
        expectedValue: 'unique file content',
        actualValue: context.duplicateFile.id,
        message: `Exact file content matches earlier document '${context.duplicateFile.originalFilename}' (${context.duplicateFile.id}).`,
      });
    }

    for (const invoice of context.invoices) {
      const matches = context.duplicateInvoicesById.get(invoice.id) ?? [];
      for (const match of matches) {
        issues.push({
          extractedInvoiceId: invoice.id,
          ruleCode: VALIDATION_RULE_CODES.DUPLICATE_INVOICE_NUMBER,
          fieldName: 'invoiceNumber',
          severity: ValidationSeverity.ERROR,
          expectedValue: 'unique invoice number',
          actualValue: match.invoiceNumber ?? '',
          message: `Duplicate invoice number '${match.invoiceNumber}' already exists in document '${match.document.originalFilename}' (${match.documentId}).`,
        });
      }
    }

    return issues;
  }
}
