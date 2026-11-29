import { NotFoundException } from '@nestjs/common';
import { DocumentStatus, Prisma, ValidationStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { ManualCorrectionService } from './manual-correction.service';
import { ValidationRepository } from './validation.repository';
import { ValidationService } from './validation.service';

describe('ManualCorrectionService', () => {
  const mockTx = {
    extractedInvoice: { update: jest.fn() },
    invoiceCorrection: { create: jest.fn() },
    processingLog: { create: jest.fn() },
  };

  const mockPrisma = {
    document: { findUnique: jest.fn() },
    extractedInvoice: { findFirst: jest.fn() },
    $transaction: jest.fn((cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  } as unknown as PrismaService;

  const mockValidationRepository = {
    findIssuesByDocument: jest.fn(),
    findIssueById: jest.fn(),
    updateIssueStatus: jest.fn(),
    countOpenIssues: jest.fn(),
    updateDocumentStatus: jest.fn(),
  } as unknown as ValidationRepository;

  const mockValidationService = {
    validateDocument: jest.fn(),
  } as unknown as ValidationService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('records audit diffs, clears uncertain flags, and re-validates invoice', async () => {
    const baseInvoice = {
      id: 'inv-1',
      documentId: 'doc-1',
      invoiceNumber: 'INV-100',
      invoiceDate: new Date('2026-11-28T00:00:00.000Z'),
      rawInvoiceDate: '28 Nov 2026',
      supplierName: 'CareGuide',
      customerName: 'Cottage',
      currency: 'USD',
      subtotal: new Prisma.Decimal(100),
      tax: new Prisma.Decimal(15),
      total: new Prisma.Decimal(200),
      lineItems: [],
      confidenceMap: { uncertainFields: ['total'] },
      isManuallyCorrected: false,
      correctedBy: null,
      correctedAt: null,
      sourcePageStart: 1,
      sourcePageEnd: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    (mockPrisma.extractedInvoice.findFirst as jest.Mock).mockResolvedValue(baseInvoice);
    mockTx.extractedInvoice.update.mockResolvedValue({
      ...baseInvoice,
      total: new Prisma.Decimal(115),
      isManuallyCorrected: true,
      correctedBy: 'abedin',
      correctedAt: new Date(),
    });
    (mockValidationService.validateDocument as jest.Mock).mockResolvedValue({
      documentId: 'doc-1',
      status: DocumentStatus.COMPLETED,
      totalIssues: 0,
      errorCount: 0,
      warningCount: 0,
      issues: [],
    });

    const service = new ManualCorrectionService(
      mockPrisma,
      mockValidationRepository,
      mockValidationService,
    );

    const result = await service.applyManualCorrection('doc-1', 'inv-1', {
      total: 115,
      correctedBy: 'abedin',
      reason: 'Fixed OCR typo on total',
    });

    expect(result.correctionsCount).toBe(1);
    expect(mockTx.invoiceCorrection.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        extractedInvoiceId: 'inv-1',
        fieldName: 'total',
        previousValue: 200,
        newValue: 115,
        correctedBy: 'abedin',
      }),
    });
    expect(mockTx.extractedInvoice.update).toHaveBeenCalledWith({
      where: { id: 'inv-1' },
      data: expect.objectContaining({
        isManuallyCorrected: true,
        confidenceMap: { uncertainFields: [] },
      }),
    });
    expect(result.validation.status).toBe(DocumentStatus.COMPLETED);
  });

  it('throws NotFoundException when invoice does not belong to document', async () => {
    (mockPrisma.extractedInvoice.findFirst as jest.Mock).mockResolvedValue(null);
    const service = new ManualCorrectionService(
      mockPrisma,
      mockValidationRepository,
      mockValidationService,
    );

    await expect(
      service.applyManualCorrection('doc-1', 'missing-inv', { total: 100 }),
    ).rejects.toThrow(NotFoundException);
  });

  it('marks document COMPLETED when last open validation issue is resolved', async () => {
    (mockValidationRepository.findIssueById as jest.Mock).mockResolvedValue({
      id: 'issue-1',
      documentId: 'doc-1',
    });
    (mockValidationRepository.updateIssueStatus as jest.Mock).mockResolvedValue({
      id: 'issue-1',
      status: ValidationStatus.RESOLVED,
    });
    (mockValidationRepository.countOpenIssues as jest.Mock).mockResolvedValue(0);

    const service = new ManualCorrectionService(
      mockPrisma,
      mockValidationRepository,
      mockValidationService,
    );

    const result = await service.updateIssueStatus('issue-1', {
      status: ValidationStatus.RESOLVED,
    });

    expect(result.documentStatus).toBe(DocumentStatus.COMPLETED);
    expect(mockValidationRepository.updateDocumentStatus).toHaveBeenCalledWith(
      'doc-1',
      DocumentStatus.COMPLETED,
    );
  });
});
