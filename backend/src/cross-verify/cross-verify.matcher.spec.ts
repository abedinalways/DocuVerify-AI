import { CrossVerifyStatus, CrossVerifyType, ExtractedInvoice, Prisma } from '@prisma/client';
import { CrossVerifyMatcher } from './cross-verify.matcher';

function makeInvoice(overrides: Partial<ExtractedInvoice> = {}): ExtractedInvoice {
  return {
    id: 'inv-1',
    documentId: 'doc-1',
    invoiceNumber: 'INV-2026-10',
    invoiceDate: new Date('2026-11-28T00:00:00.000Z'),
    rawInvoiceDate: '28 Nov 2026',
    supplierName: 'CareGuide BD',
    customerName: 'Cottage Care',
    currency: 'USD',
    subtotal: new Prisma.Decimal(100),
    tax: new Prisma.Decimal(15),
    total: new Prisma.Decimal(115),
    lineItems: [],
    confidenceMap: {},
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

describe('CrossVerifyMatcher', () => {
  const matcher = new CrossVerifyMatcher();

  it('matches identical PDF-to-PDF invoices cleanly', () => {
    const source = matcher.fromExtractedInvoices([makeInvoice()], 'Source');
    const target = matcher.fromExtractedInvoices([makeInvoice()], 'Target');

    const result = matcher.evaluate(source, target, CrossVerifyType.PDF_TO_PDF);
    expect(result.status).toBe(CrossVerifyStatus.MATCHED);
    expect(result.matchScore).toBe(1);
    expect(result.discrepancies).toEqual([]);
  });

  it('detects amount mismatch and missing rows in PDF-to-Excel verification', () => {
    const source = matcher.fromExtractedInvoices(
      [
        makeInvoice({ invoiceNumber: 'INV-1', total: new Prisma.Decimal(115) }),
        makeInvoice({ id: 'inv-2', invoiceNumber: 'INV-2', total: new Prisma.Decimal(300) }),
      ],
      'PDF',
    );

    const sheetsJson = [
      {
        sheet_name: 'Ledger',
        row_count: 1,
        columns: ['Invoice No', 'Vendor', 'Grand Total'],
        rows: [
          {
            'Invoice No': 'INV-1',
            Vendor: 'CareGuide BD',
            'Grand Total': '$125.00',
          },
        ],
      },
    ];

    const target = matcher.fromSpreadsheetData(sheetsJson, [], 'Excel');
    const result = matcher.evaluate(source, target, CrossVerifyType.PDF_TO_EXCEL);

    expect(result.status).toBe(CrossVerifyStatus.PARTIAL_MATCH);
    expect(result.discrepancies).toHaveLength(2);
    expect(result.discrepancies[0]).toEqual(
      expect.objectContaining({
        invoiceNumber: 'INV-1',
        field: 'total',
        difference: -10,
        status: 'MISMATCH',
      }),
    );
    expect(result.discrepancies[1]).toEqual(
      expect.objectContaining({
        invoiceNumber: 'INV-2',
        status: 'MISSING_IN_TARGET',
      }),
    );
  });
});
