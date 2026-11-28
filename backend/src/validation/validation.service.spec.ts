import { Document, DocumentStatus, ExtractedInvoice, Prisma, ValidationSeverity } from '@prisma/client';
import { ValidationRepository } from './validation.repository';
import { ValidationService } from './validation.service';

describe('ValidationService', () => {
  const mockRepository = {
    loadValidationData: jest.fn(),
    appendLog: jest.fn(),
    replaceValidationIssues: jest.fn(),
  } as unknown as ValidationRepository;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('marks document COMPLETED when zero issues are found', async () => {
    (mockRepository.loadValidationData as jest.Mock).mockResolvedValue({
      document: { id: 'doc-1', originalFilename: 'ok.pdf' } as Document,
      invoices: [
        {
          id: 'inv-1',
          documentId: 'doc-1',
          invoiceNumber: 'INV-1',
          invoiceDate: new Date('2026-11-28T00:00:00.000Z'),
          rawInvoiceDate: '2026-11-28',
          supplierName: 'CareGuide',
          customerName: 'Cottage',
          currency: 'USD',
          subtotal: new Prisma.Decimal(100),
          tax: new Prisma.Decimal(10),
          total: new Prisma.Decimal(110),
          lineItems: [{ description: 'Item', quantity: 1, unitPrice: 100, amount: 100 }],
          confidenceMap: { uncertainFields: [] },
        } as unknown as ExtractedInvoice,
      ],
      duplicateFile: null,
      duplicateInvoicesById: new Map(),
    });
    (mockRepository.replaceValidationIssues as jest.Mock).mockResolvedValue([]);

    const service = new ValidationService(mockRepository);
    const result = await service.validateDocument('doc-1');

    expect(result.status).toBe(DocumentStatus.COMPLETED);
    expect(result.totalIssues).toBe(0);
  });

  it('flags document NEEDS_REVIEW when validation issues are persisted', async () => {
    (mockRepository.loadValidationData as jest.Mock).mockResolvedValue({
      document: { id: 'doc-2', originalFilename: 'bad.pdf' } as Document,
      invoices: [],
      duplicateFile: null,
      duplicateInvoicesById: new Map(),
    });
    (mockRepository.replaceValidationIssues as jest.Mock).mockResolvedValue([
      {
        id: 'issue-1',
        severity: ValidationSeverity.ERROR,
        ruleCode: 'NO_INVOICES_EXTRACTED',
      },
    ]);

    const service = new ValidationService(mockRepository);
    const result = await service.validateDocument('doc-2');

    expect(result.status).toBe(DocumentStatus.NEEDS_REVIEW);
    expect(result.errorCount).toBe(1);
  });
});
