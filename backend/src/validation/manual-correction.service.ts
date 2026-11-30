import { Injectable, NotFoundException } from '@nestjs/common';
import {
  DocumentStatus,
  ExtractedInvoice,
  Prisma,
  ProcessingStage,
  StageStatus,
} from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { toExtractedInvoiceDto } from '../documents/documents.mapper';
import { CorrectInvoiceDto } from './dto/correct-invoice.dto';
import { ResolveIssueDto } from './dto/resolve-issue.dto';
import { ValidationRepository } from './validation.repository';
import { ValidationService } from './validation.service';

interface FieldDiff {
  fieldName: string;
  previousValue: unknown;
  newValue: unknown;
}

@Injectable()
export class ManualCorrectionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly validationRepository: ValidationRepository,
    private readonly validationService: ValidationService,
  ) {}

  async getDocumentValidation(documentId: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
      select: { id: true, status: true },
    });
    if (!doc) {
      throw new NotFoundException(`Document '${documentId}' was not found.`);
    }

    const issues = await this.validationRepository.findIssuesByDocument(documentId);
    return {
      documentId: doc.id,
      status: doc.status,
      issues,
    };
  }

  async applyManualCorrection(
    documentId: string,
    invoiceId: string,
    dto: CorrectInvoiceDto,
  ) {
    const existing = await this.prisma.extractedInvoice.findFirst({
      where: { id: invoiceId, documentId },
    });
    if (!existing) {
      throw new NotFoundException(
        `Extracted invoice '${invoiceId}' was not found on document '${documentId}'.`,
      );
    }

    const diffs = this.computeFieldDiffs(existing, dto);
    const updatedConfidenceMap = this.clearCorrectedUncertainFields(
      existing.confidenceMap,
      diffs.map((d) => d.fieldName),
    );
    const updateData = this.buildInvoiceUpdateData(dto, updatedConfidenceMap);

    const updatedInvoice = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.extractedInvoice.update({
        where: { id: invoiceId },
        data: updateData,
      });

      for (const diff of diffs) {
        await tx.invoiceCorrection.create({
          data: {
            extractedInvoiceId: invoiceId,
            fieldName: diff.fieldName,
            previousValue: (diff.previousValue ?? Prisma.JsonNull) as Prisma.InputJsonValue,
            newValue: (diff.newValue ?? Prisma.JsonNull) as Prisma.InputJsonValue,
            correctedBy: dto.correctedBy ?? null,
            reason: dto.reason ?? null,
          },
        });
      }

      await tx.processingLog.create({
        data: {
          documentId,
          stage: ProcessingStage.MANUAL_CORRECTION,
          status: StageStatus.SUCCEEDED,
          message:
            diffs.length > 0
              ? `Updated fields: ${diffs.map((d) => d.fieldName).join(', ')}.`
              : 'Manual review confirmed with no field value changes.',
        },
      });

      return saved;
    });

    const validation = await this.validationService.validateDocument(documentId);

    return {
      invoice: toExtractedInvoiceDto(updatedInvoice),
      correctionsCount: diffs.length,
      validation,
    };
  }

  async updateIssueStatus(issueId: string, dto: ResolveIssueDto) {
    const existing = await this.validationRepository.findIssueById(issueId);
    if (!existing) {
      throw new NotFoundException(`Validation issue '${issueId}' was not found.`);
    }

    const updatedIssue = await this.validationRepository.updateIssueStatus(issueId, dto.status);
    const openCount = await this.validationRepository.countOpenIssues(existing.documentId);
    const nextDocStatus =
      openCount === 0 ? DocumentStatus.COMPLETED : DocumentStatus.NEEDS_REVIEW;

    await this.validationRepository.updateDocumentStatus(existing.documentId, nextDocStatus);

    return {
      issue: updatedIssue,
      documentStatus: nextDocStatus,
      openIssuesCount: openCount,
    };
  }

  private computeFieldDiffs(existing: ExtractedInvoice, dto: CorrectInvoiceDto): FieldDiff[] {
    const diffs: FieldDiff[] = [];

    const checkScalar = (
      fieldName: string,
      prevVal: unknown,
      nextVal: unknown,
    ) => {
      if (nextVal === undefined) {
        return;
      }
      if (prevVal !== nextVal) {
        diffs.push({ fieldName, previousValue: prevVal, newValue: nextVal });
      }
    };

    checkScalar('invoiceNumber', existing.invoiceNumber, dto.invoiceNumber);
    checkScalar(
      'invoiceDate',
      existing.invoiceDate ? existing.invoiceDate.toISOString().slice(0, 10) : null,
      dto.invoiceDate,
    );
    checkScalar('supplierName', existing.supplierName, dto.supplierName);
    checkScalar('customerName', existing.customerName, dto.customerName);
    checkScalar('currency', existing.currency, dto.currency);
    checkScalar(
      'subtotal',
      existing.subtotal !== null ? Number(existing.subtotal) : null,
      dto.subtotal,
    );
    checkScalar('tax', existing.tax !== null ? Number(existing.tax) : null, dto.tax);
    checkScalar('total', existing.total !== null ? Number(existing.total) : null, dto.total);

    if (dto.lineItems !== undefined) {
      const prevJson = JSON.stringify(existing.lineItems);
      const nextJson = JSON.stringify(dto.lineItems);
      if (prevJson !== nextJson) {
        diffs.push({
          fieldName: 'lineItems',
          previousValue: existing.lineItems,
          newValue: dto.lineItems,
        });
      }
    }

    return diffs;
  }

  private buildInvoiceUpdateData(
    dto: CorrectInvoiceDto,
    confidenceMap: Prisma.InputJsonValue,
  ): Prisma.ExtractedInvoiceUpdateInput {
    const data: Prisma.ExtractedInvoiceUpdateInput = {
      isManuallyCorrected: true,
      correctedBy: dto.correctedBy ?? null,
      correctedAt: new Date(),
      confidenceMap,
    };

    if (dto.invoiceNumber !== undefined) {
      data.invoiceNumber = dto.invoiceNumber;
    }
    if (dto.invoiceDate !== undefined) {
      data.invoiceDate = dto.invoiceDate ? new Date(`${dto.invoiceDate}T00:00:00.000Z`) : null;
      data.rawInvoiceDate = dto.invoiceDate;
    }
    if (dto.supplierName !== undefined) {
      data.supplierName = dto.supplierName;
    }
    if (dto.customerName !== undefined) {
      data.customerName = dto.customerName;
    }
    if (dto.currency !== undefined) {
      data.currency = dto.currency;
    }
    if (dto.subtotal !== undefined) {
      data.subtotal = dto.subtotal !== null ? new Prisma.Decimal(dto.subtotal) : null;
    }
    if (dto.tax !== undefined) {
      data.tax = dto.tax !== null ? new Prisma.Decimal(dto.tax) : null;
    }
    if (dto.total !== undefined) {
      data.total = dto.total !== null ? new Prisma.Decimal(dto.total) : null;
    }
    if (dto.lineItems !== undefined) {
      data.lineItems = dto.lineItems as unknown as Prisma.InputJsonValue;
    }

    return data;
  }

  private clearCorrectedUncertainFields(
    rawMap: unknown,
    correctedFields: string[],
  ): Prisma.InputJsonValue {
    const mapObj =
      rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap)
        ? { ...(rawMap as Record<string, unknown>) }
        : {};

    if (Array.isArray(mapObj.uncertainFields) && correctedFields.length > 0) {
      const correctedSet = new Set(correctedFields);
      mapObj.uncertainFields = mapObj.uncertainFields.filter(
        (field) => typeof field === 'string' && !correctedSet.has(field),
      );
    }

    return mapObj as Prisma.InputJsonValue;
  }
}
