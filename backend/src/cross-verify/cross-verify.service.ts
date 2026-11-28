import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CrossVerifyType, DocumentStatus, DocumentType } from '@prisma/client';
import { CrossVerifyMatcher } from './cross-verify.matcher';
import { CrossVerifyDocumentRecord, CrossVerifyRepository } from './cross-verify.repository';
import { NormalizedComparisonRecord } from './cross-verify.types';
import {
  CreateCrossVerificationDto,
  QueryCrossVerificationsDto,
} from './dto/cross-verify.dto';

const READY_STATUSES = new Set<DocumentStatus>([
  DocumentStatus.COMPLETED,
  DocumentStatus.NEEDS_REVIEW,
]);

@Injectable()
export class CrossVerifyService {
  constructor(
    private readonly repository: CrossVerifyRepository,
    private readonly matcher: CrossVerifyMatcher,
  ) {}

  async verifyDocuments(dto: CreateCrossVerificationDto) {
    if (dto.sourceDocumentId === dto.targetDocumentId) {
      throw new BadRequestException('Source and target documents must be different.');
    }

    const startedAt = Date.now();
    const { source, target } = await this.repository.loadDocumentsPair(
      dto.sourceDocumentId,
      dto.targetDocumentId,
    );

    if (!source) {
      throw new NotFoundException(`Source document '${dto.sourceDocumentId}' was not found.`);
    }
    if (!target) {
      throw new NotFoundException(`Target document '${dto.targetDocumentId}' was not found.`);
    }

    this.assertReadyForVerification(source, 'Source');
    this.assertReadyForVerification(target, 'Target');

    const verificationType = this.resolveVerificationType(source.documentType, target.documentType);
    const sourceRecords = this.extractRecords(source, 'Source');
    const targetRecords = this.extractRecords(target, 'Target');

    const evaluation = this.matcher.evaluate(sourceRecords, targetRecords, verificationType);
    const durationMs = Date.now() - startedAt;

    return this.repository.saveVerification(
      source.id,
      target.id,
      evaluation,
      durationMs,
    );
  }

  async listVerifications(query: QueryCrossVerificationsDto) {
    const { items, total } = await this.repository.findMany(query);
    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getVerificationById(id: string) {
    const verification = await this.repository.findById(id);
    if (!verification) {
      throw new NotFoundException(`Cross-verification record '${id}' was not found.`);
    }
    return verification;
  }

  private assertReadyForVerification(doc: CrossVerifyDocumentRecord, role: string): void {
    if (!READY_STATUSES.has(doc.status)) {
      throw new BadRequestException(
        `${role} document '${doc.originalFilename}' is not ready for cross-verification (status: ${doc.status}).`,
      );
    }
  }

  private resolveVerificationType(
    sourceType: DocumentType,
    targetType: DocumentType,
  ): CrossVerifyType {
    const hasSpreadsheet =
      sourceType === DocumentType.SPREADSHEET || targetType === DocumentType.SPREADSHEET;
    const bothSpreadsheets =
      sourceType === DocumentType.SPREADSHEET && targetType === DocumentType.SPREADSHEET;

    if (bothSpreadsheets) {
      throw new BadRequestException(
        'Cross-verification requires PDF-to-PDF/Image or PDF-to-Excel/CSV document pairs.',
      );
    }

    return hasSpreadsheet ? CrossVerifyType.PDF_TO_EXCEL : CrossVerifyType.PDF_TO_PDF;
  }

  private extractRecords(
    doc: CrossVerifyDocumentRecord,
    label: string,
  ): NormalizedComparisonRecord[] {
    if (doc.documentType === DocumentType.SPREADSHEET) {
      return this.matcher.fromSpreadsheetData(
        doc.content?.sheetsJson ?? null,
        doc.extractedInvoices,
        label,
      );
    }
    return this.matcher.fromExtractedInvoices(doc.extractedInvoices, label);
  }
}
