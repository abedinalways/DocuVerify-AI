import { Document, ExtractedInvoice, Prisma, ValidationSeverity } from '@prisma/client';
import { DuplicateDetectionRule } from './rules/duplicate-detection.rule';
import { NumericConsistencyRule } from './rules/numeric-consistency.rule';
import { RequiredFieldsRule } from './rules/required-fields.rule';
import { VALIDATION_RULE_CODES, ValidationRuleContext } from './validation.types';

function makeInvoice(overrides: Partial<ExtractedInvoice> = {}): ExtractedInvoice {
  return {
    id: 'inv-1',
    documentId: 'doc-1',
    invoiceNumber: 'INV-100',
    invoiceDate: new Date('2026-11-28T00:00:00.000Z'),
    rawInvoiceDate: '28 Nov 2026',
    supplierName: 'CareGuide BD',
    customerName: 'Cottage Care',
    currency: 'USD',
    subtotal: new Prisma.Decimal(100),
    tax: new Prisma.Decimal(15),
    total: new Prisma.Decimal(115),
    lineItems: [{ description: 'Gloves', quantity: 10, unitPrice: 10, amount: 100 }],
    confidenceMap: { uncertainFields: [] },
    rawAiResponse: null,
    isManuallyCorrected: false,
    correctedBy: null,
    correctedAt: null,
    sourcePageStart: 1,
    sourcePageEnd: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeContext(overrides: Partial<ValidationRuleContext> = {}): ValidationRuleContext {
  return {
    document: {
      id: 'doc-1',
      originalFilename: 'invoice.pdf',
      sha256Hash: 'hash-1',
    } as Document,
    invoices: [makeInvoice()],
    duplicateFile: null,
    duplicateInvoicesById: new Map(),
    ...overrides,
  };
}

describe('Validation Rules', () => {
  const requiredRule = new RequiredFieldsRule();
  const numericRule = new NumericConsistencyRule();
  const duplicateRule = new DuplicateDetectionRule();

  it('passes cleanly on a valid invoice', () => {
    const ctx = makeContext();
    expect(requiredRule.evaluate(ctx)).toEqual([]);
    expect(numericRule.evaluate(ctx)).toEqual([]);
    expect(duplicateRule.evaluate(ctx)).toEqual([]);
  });

  it('flags missing required fields and low confidence fields', () => {
    const ctx = makeContext({
      invoices: [
        makeInvoice({
          invoiceNumber: null,
          supplierName: null,
          currency: null,
          confidenceMap: { uncertainFields: ['customerName'], total: 0.45 },
        }),
      ],
    });

    const issues = requiredRule.evaluate(ctx);
    const codes = issues.map((i) => i.ruleCode);
    const lowConfidenceFields = issues
      .filter((i) => i.ruleCode === VALIDATION_RULE_CODES.LOW_CONFIDENCE_FIELD)
      .map((i) => i.fieldName);
    expect(codes).toContain(VALIDATION_RULE_CODES.MISSING_REQUIRED_FIELD);
    expect(codes).toContain(VALIDATION_RULE_CODES.LOW_CONFIDENCE_FIELD);
    expect(lowConfidenceFields).toEqual(expect.arrayContaining(['customerName', 'total']));
    expect(issues.some((i) => i.severity === ValidationSeverity.ERROR)).toBe(true);
  });

  it('catches line-item, subtotal, total math mismatches and negative values', () => {
    const ctx = makeContext({
      invoices: [
        makeInvoice({
          subtotal: new Prisma.Decimal(120),
          tax: new Prisma.Decimal(-5),
          total: new Prisma.Decimal(200),
          lineItems: [{ description: 'Item', quantity: 2, unitPrice: 50, amount: 90 }],
        }),
      ],
    });

    const issues = numericRule.evaluate(ctx);
    const codes = issues.map((i) => i.ruleCode);
    expect(codes).toContain(VALIDATION_RULE_CODES.INVALID_NUMERIC_VALUE);
    expect(codes).toContain(VALIDATION_RULE_CODES.LINE_ITEM_MATH_MISMATCH);
    expect(codes).toContain(VALIDATION_RULE_CODES.SUBTOTAL_LINE_ITEMS_MISMATCH);
    expect(codes).toContain(VALIDATION_RULE_CODES.TOTAL_MATH_MISMATCH);
  });

  it('detects duplicate file hashes and duplicate invoice numbers', () => {
    const ctx = makeContext({
      duplicateFile: { id: 'doc-0', originalFilename: 'prev.pdf' },
      duplicateInvoicesById: new Map([
        [
          'inv-1',
          [
            {
              id: 'inv-0',
              documentId: 'doc-0',
              invoiceNumber: 'INV-100',
              supplierName: 'CareGuide BD',
              document: { originalFilename: 'prev.pdf' },
            },
          ],
        ],
      ]),
    });

    const issues = duplicateRule.evaluate(ctx);
    const codes = issues.map((i) => i.ruleCode);
    expect(codes).toContain(VALIDATION_RULE_CODES.DUPLICATE_FILE_CONTENT);
    expect(codes).toContain(VALIDATION_RULE_CODES.DUPLICATE_INVOICE_NUMBER);
  });
});
