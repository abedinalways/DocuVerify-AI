import { ExtractedInvoice, ValidationSeverity } from '@prisma/client';
import {
  NUMERIC_TOLERANCE,
  VALIDATION_RULE_CODES,
  ValidationIssueDraft,
  ValidationRule,
  ValidationRuleContext,
  decimalToFiniteNumber,
  parseLineItems,
} from '../validation.types';

export class NumericConsistencyRule implements ValidationRule {
  evaluate(context: ValidationRuleContext): ValidationIssueDraft[] {
    const issues: ValidationIssueDraft[] = [];

    for (const invoice of context.invoices) {
      issues.push(...this.validateInvoice(invoice));
    }

    return issues;
  }

  private validateInvoice(invoice: ExtractedInvoice): ValidationIssueDraft[] {
    const issues: ValidationIssueDraft[] = [];

    if (!invoice.invoiceDate && invoice.rawInvoiceDate) {
      issues.push({
        extractedInvoiceId: invoice.id,
        ruleCode: VALIDATION_RULE_CODES.INVALID_DATE_VALUE,
        fieldName: 'invoiceDate',
        severity: ValidationSeverity.WARNING,
        actualValue: invoice.rawInvoiceDate,
        message: `Invoice date '${invoice.rawInvoiceDate}' could not be parsed to a valid ISO date.`,
      });
    }

    const subtotal = decimalToFiniteNumber(invoice.subtotal);
    const tax = decimalToFiniteNumber(invoice.tax);
    const total = decimalToFiniteNumber(invoice.total);
    const lineItems = parseLineItems(invoice.lineItems);

    issues.push(...this.validateNonNegativeAmounts(invoice.id, subtotal, tax, total));
    issues.push(...this.validateLineItems(invoice.id, lineItems, subtotal));

    if (subtotal !== null && total !== null) {
      const expectedTotal = Number((subtotal + (tax ?? 0)).toFixed(2));
      if (Math.abs(expectedTotal - total) > NUMERIC_TOLERANCE) {
        issues.push({
          extractedInvoiceId: invoice.id,
          ruleCode: VALIDATION_RULE_CODES.TOTAL_MATH_MISMATCH,
          fieldName: 'total',
          severity: ValidationSeverity.ERROR,
          expectedValue: expectedTotal.toFixed(2),
          actualValue: total.toFixed(2),
          message: `Subtotal (${subtotal.toFixed(2)}) + tax (${(tax ?? 0).toFixed(2)}) = ${expectedTotal.toFixed(2)}, but total is ${total.toFixed(2)}.`,
        });
      }
    }

    return issues;
  }

  private validateNonNegativeAmounts(
    invoiceId: string,
    subtotal: number | null,
    tax: number | null,
    total: number | null,
  ): ValidationIssueDraft[] {
    const issues: ValidationIssueDraft[] = [];

    if (subtotal !== null && subtotal < 0) {
      issues.push({
        extractedInvoiceId: invoiceId,
        ruleCode: VALIDATION_RULE_CODES.INVALID_NUMERIC_VALUE,
        fieldName: 'subtotal',
        severity: ValidationSeverity.ERROR,
        actualValue: String(subtotal),
        message: `Subtotal cannot be negative (${subtotal}).`,
      });
    }

    if (tax !== null && tax < 0) {
      issues.push({
        extractedInvoiceId: invoiceId,
        ruleCode: VALIDATION_RULE_CODES.INVALID_NUMERIC_VALUE,
        fieldName: 'tax',
        severity: ValidationSeverity.ERROR,
        actualValue: String(tax),
        message: `Tax cannot be negative (${tax}).`,
      });
    }

    if (total !== null && total <= 0) {
      issues.push({
        extractedInvoiceId: invoiceId,
        ruleCode: VALIDATION_RULE_CODES.INVALID_NUMERIC_VALUE,
        fieldName: 'total',
        severity: ValidationSeverity.ERROR,
        actualValue: String(total),
        message: `Total must be greater than zero (${total}).`,
      });
    }

    return issues;
  }

  private validateLineItems(
    invoiceId: string,
    lineItems: ReturnType<typeof parseLineItems>,
    subtotal: number | null,
  ): ValidationIssueDraft[] {
    const issues: ValidationIssueDraft[] = [];
    let lineItemsSum = 0;
    let countedAmountItems = 0;

    lineItems.forEach((item, index) => {
      const lineLabel = `lineItems[${index}]`;

      if (item.quantity !== null && item.quantity <= 0) {
        issues.push({
          extractedInvoiceId: invoiceId,
          ruleCode: VALIDATION_RULE_CODES.INVALID_NUMERIC_VALUE,
          fieldName: `${lineLabel}.quantity`,
          severity: ValidationSeverity.ERROR,
          actualValue: String(item.quantity),
          message: `Line item ${index + 1} quantity must be positive (${item.quantity}).`,
        });
      }

      if (item.unitPrice !== null && item.unitPrice < 0) {
        issues.push({
          extractedInvoiceId: invoiceId,
          ruleCode: VALIDATION_RULE_CODES.INVALID_NUMERIC_VALUE,
          fieldName: `${lineLabel}.unitPrice`,
          severity: ValidationSeverity.ERROR,
          actualValue: String(item.unitPrice),
          message: `Line item ${index + 1} unit price cannot be negative (${item.unitPrice}).`,
        });
      }

      if (item.amount !== null) {
        countedAmountItems += 1;
        lineItemsSum += item.amount;
        if (item.amount < 0) {
          issues.push({
            extractedInvoiceId: invoiceId,
            ruleCode: VALIDATION_RULE_CODES.INVALID_NUMERIC_VALUE,
            fieldName: `${lineLabel}.amount`,
            severity: ValidationSeverity.ERROR,
            actualValue: String(item.amount),
            message: `Line item ${index + 1} amount cannot be negative (${item.amount}).`,
          });
        }
      }

      if (item.quantity !== null && item.unitPrice !== null && item.amount !== null) {
        const expectedAmount = Number((item.quantity * item.unitPrice).toFixed(2));
        if (Math.abs(expectedAmount - item.amount) > NUMERIC_TOLERANCE) {
          issues.push({
            extractedInvoiceId: invoiceId,
            ruleCode: VALIDATION_RULE_CODES.LINE_ITEM_MATH_MISMATCH,
            fieldName: `${lineLabel}.amount`,
            severity: ValidationSeverity.ERROR,
            expectedValue: expectedAmount.toFixed(2),
            actualValue: item.amount.toFixed(2),
            message: `Line item ${index + 1}: ${item.quantity} x ${item.unitPrice} = ${expectedAmount.toFixed(2)}, but amount is ${item.amount.toFixed(2)}.`,
          });
        }
      }
    });

    if (countedAmountItems > 0 && subtotal !== null) {
      const expectedSubtotal = Number(lineItemsSum.toFixed(2));
      if (Math.abs(expectedSubtotal - subtotal) > NUMERIC_TOLERANCE) {
        issues.push({
          extractedInvoiceId: invoiceId,
          ruleCode: VALIDATION_RULE_CODES.SUBTOTAL_LINE_ITEMS_MISMATCH,
          fieldName: 'subtotal',
          severity: ValidationSeverity.ERROR,
          expectedValue: expectedSubtotal.toFixed(2),
          actualValue: subtotal.toFixed(2),
          message: `Line items sum to ${expectedSubtotal.toFixed(2)}, which does not match subtotal ${subtotal.toFixed(2)}.`,
        });
      }
    }

    return issues;
  }
}
