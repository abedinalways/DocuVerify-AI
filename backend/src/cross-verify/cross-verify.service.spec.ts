import { BadRequestException } from '@nestjs/common';
import { CrossVerifyStatus, CrossVerifyType, DocumentStatus, DocumentType, Prisma } from '@prisma/client';
import { CrossVerifyMatcher } from './cross-verify.matcher';
import { CrossVerifyRepository } from './cross-verify.repository';
import { CrossVerifyService } from './cross-verify.service';

describe('CrossVerifyService', () => {
  const mockRepository = {
    loadDocumentsPair: jest.fn(),
    saveVerification: jest.fn(),
    findMany: jest.fn(),
    findById: jest.fn(),
  } as unknown as CrossVerifyRepository;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects comparing a document against itself', async () => {
    const service = new CrossVerifyService(mockRepository, new CrossVerifyMatcher());
    await expect(
      service.verifyDocuments({
        sourceDocumentId: 'doc-1',
        targetDocumentId: 'doc-1',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects documents that are not yet processed', async () => {
    (mockRepository.loadDocumentsPair as jest.Mock).mockResolvedValue({
      source: {
        id: 'doc-1',
        originalFilename: 'a.pdf',
        status: DocumentStatus.PENDING,
        documentType: DocumentType.PDF,
      },
      target: {
        id: 'doc-2',
        originalFilename: 'b.pdf',
        status: DocumentStatus.COMPLETED,
        documentType: DocumentType.PDF,
      },
    });

    const service = new CrossVerifyService(mockRepository, new CrossVerifyMatcher());
    await expect(
      service.verifyDocuments({
        sourceDocumentId: 'doc-1',
        targetDocumentId: 'doc-2',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('evaluates PDF_TO_EXCEL pair and persists verification summary', async () => {
    (mockRepository.loadDocumentsPair as jest.Mock).mockResolvedValue({
      source: {
        id: 'doc-pdf',
        originalFilename: 'invoice.pdf',
        status: DocumentStatus.COMPLETED,
        documentType: DocumentType.PDF,
        extractedInvoices: [
          {
            id: 'inv-1',
            invoiceNumber: 'INV-500',
            supplierName: 'CareGuide',
            customerName: 'Cottage',
            invoiceDate: null,
            rawInvoiceDate: null,
            currency: 'USD',
            subtotal: new Prisma.Decimal(100),
            tax: new Prisma.Decimal(10),
            total: new Prisma.Decimal(110),
          },
        ],
        content: null,
      },
      target: {
        id: 'doc-xlsx',
        originalFilename: 'ledger.xlsx',
        status: DocumentStatus.COMPLETED,
        documentType: DocumentType.SPREADSHEET,
        extractedInvoices: [],
        content: {
          sheetsJson: [
            {
              sheet_name: 'Sheet1',
              row_count: 1,
              columns: ['invoice_no', 'supplier', 'total'],
              rows: [{ invoice_no: 'INV-500', supplier: 'CareGuide', total: 110 }],
            },
          ],
        },
      },
    });
    (mockRepository.saveVerification as jest.Mock).mockImplementation(
      async (sourceDocumentId, targetDocumentId, evaluation) => ({
        id: 'cv-1',
        sourceDocumentId,
        targetDocumentId,
        ...evaluation,
      }),
    );

    const service = new CrossVerifyService(mockRepository, new CrossVerifyMatcher());
    const result = await service.verifyDocuments({
      sourceDocumentId: 'doc-pdf',
      targetDocumentId: 'doc-xlsx',
    });

    expect(result.verificationType).toBe(CrossVerifyType.PDF_TO_EXCEL);
    expect(result.status).toBe(CrossVerifyStatus.MATCHED);
    expect(mockRepository.saveVerification).toHaveBeenCalledTimes(1);
  });
});
