import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { CrossVerifyController } from '../src/cross-verify/cross-verify.controller';
import { CrossVerifyService } from '../src/cross-verify/cross-verify.service';
import { DocumentsController } from '../src/documents/documents.controller';
import { DocumentsService } from '../src/documents/documents.service';
import { HealthController } from '../src/health/health.controller';
import { HealthService } from '../src/health/health.service';
import { SearchController } from '../src/search/search.controller';
import { SearchService } from '../src/search/search.service';
import { ManualCorrectionService } from '../src/validation/manual-correction.service';
import { ValidationController } from '../src/validation/validation.controller';
import { ValidationService } from '../src/validation/validation.service';

describe('REST API Endpoints (e2e)', () => {
  let app: INestApplication;

  const sampleUuid = '11111111-1111-4111-8111-111111111111';
  const targetUuid = '22222222-2222-4222-8222-222222222222';
  const invoiceUuid = '33333333-3333-4333-8333-333333333333';

  const mockHealthService = {
    check: jest.fn().mockResolvedValue({
      status: 'ok',
      services: { postgres: 'up', redis: 'up', docProcessor: 'up' },
      timestamp: '2026-11-29T00:00:00.000Z',
    }),
  };

  const mockDocumentsService = {
    registerUploads: jest.fn().mockResolvedValue({
      totalReceived: 1,
      acceptedCount: 1,
      rejectedCount: 0,
      documents: [{ id: sampleUuid, originalFilename: 'inv.pdf', status: 'PENDING' }],
      rejected: [],
    }),
    listDocuments: jest.fn().mockResolvedValue({
      items: [{ id: sampleUuid, originalFilename: 'inv.pdf', status: 'COMPLETED' }],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }),
    getDocumentById: jest.fn().mockResolvedValue({
      id: sampleUuid,
      originalFilename: 'inv.pdf',
      status: 'COMPLETED',
    }),
    reprocessDocument: jest.fn().mockResolvedValue({
      id: sampleUuid,
      status: 'PENDING',
    }),
  };

  const mockValidationService = {
    validateDocument: jest.fn().mockResolvedValue({
      documentId: sampleUuid,
      status: 'COMPLETED',
      totalIssues: 0,
      errorCount: 0,
      warningCount: 0,
      issues: [],
    }),
  };

  const mockManualCorrectionService = {
    getDocumentValidation: jest.fn().mockResolvedValue({
      documentId: sampleUuid,
      status: 'COMPLETED',
      issues: [],
    }),
    applyManualCorrection: jest.fn().mockResolvedValue({
      invoice: { id: invoiceUuid, total: 115 },
      correctionsCount: 1,
      validation: { status: 'COMPLETED', totalIssues: 0, issues: [] },
    }),
    updateIssueStatus: jest.fn(),
  };

  const mockCrossVerifyService = {
    verifyDocuments: jest.fn().mockResolvedValue({
      id: '44444444-4444-4444-8444-444444444444',
      verificationType: 'PDF_TO_EXCEL',
      status: 'MATCHED',
      matchScore: 1,
      discrepancies: [],
    }),
    listVerifications: jest.fn().mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    }),
    getVerificationById: jest.fn(),
  };

  const mockSearchService = {
    searchDocuments: jest.fn().mockResolvedValue({
      mode: 'hybrid',
      query: 'medical',
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    }),
    getOverviewStats: jest.fn().mockResolvedValue({
      totalDocuments: 1,
      byStatus: { COMPLETED: 1 },
      byType: { PDF: 1 },
      totalExtractedInvoices: 1,
      openValidationIssues: 0,
      crossVerificationsCount: 0,
      avgProcessingTimeMs: 420,
    }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        HealthController,
        DocumentsController,
        ValidationController,
        CrossVerifyController,
        SearchController,
      ],
      providers: [
        { provide: HealthService, useValue: mockHealthService },
        { provide: DocumentsService, useValue: mockDocumentsService },
        { provide: ValidationService, useValue: mockValidationService },
        { provide: ManualCorrectionService, useValue: mockManualCorrectionService },
        { provide: CrossVerifyService, useValue: mockCrossVerifyService },
        { provide: SearchService, useValue: mockSearchService },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health returns service status', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('POST /api/documents/upload accepts multipart files', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/documents/upload')
      .attach('files', Buffer.from('%PDF-1.4 sample'), 'inv.pdf')
      .expect(201);

    expect(res.body.acceptedCount).toBe(1);
    expect(mockDocumentsService.registerUploads).toHaveBeenCalledTimes(1);
  });

  it('GET /api/documents/:id validates UUID format cleanly', async () => {
    const badRes = await request(app.getHttpServer())
      .get('/api/documents/not-a-uuid')
      .expect(400);

    expect(badRes.body.statusCode).toBe(400);

    const okRes = await request(app.getHttpServer())
      .get(`/api/documents/${sampleUuid}`)
      .expect(200);
    expect(okRes.body.id).toBe(sampleUuid);
  });

  it('PATCH /api/documents/:id/invoices/:invoiceId validates DTO and applies corrections', async () => {
    await request(app.getHttpServer())
      .patch(`/api/documents/${sampleUuid}/invoices/${invoiceUuid}`)
      .send({ invoiceDate: 'invalid-date' })
      .expect(400);

    const res = await request(app.getHttpServer())
      .patch(`/api/documents/${sampleUuid}/invoices/${invoiceUuid}`)
      .send({ total: 115, correctedBy: 'reviewer' })
      .expect(200);

    expect(res.body.correctionsCount).toBe(1);
    expect(res.body.validation.status).toBe('COMPLETED');
  });

  it('POST /api/cross-verify and GET /api/search validate inputs and respond cleanly', async () => {
    const cvRes = await request(app.getHttpServer())
      .post('/api/cross-verify')
      .send({ sourceDocumentId: sampleUuid, targetDocumentId: targetUuid })
      .expect(201);

    expect(cvRes.body.verificationType).toBe('PDF_TO_EXCEL');

    const searchRes = await request(app.getHttpServer())
      .get('/api/search?q=medical&mode=hybrid')
      .expect(200);

    expect(searchRes.body.mode).toBe('hybrid');

    const statsRes = await request(app.getHttpServer())
      .get('/api/search/stats')
      .expect(200);

    expect(statsRes.body.totalDocuments).toBe(1);
  });
});
