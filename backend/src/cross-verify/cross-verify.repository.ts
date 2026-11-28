import { Injectable } from '@nestjs/common';
import {
  CrossVerification,
  Document,
  ExtractedInvoice,
  Prisma,
  ProcessingStage,
  StageStatus,
} from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { CrossVerifyEvaluationResult } from './cross-verify.types';
import { QueryCrossVerificationsDto } from './dto/cross-verify.dto';

export type CrossVerifyDocumentRecord = Document & {
  extractedInvoices: ExtractedInvoice[];
  content: {
    sheetsJson: Prisma.JsonValue | null;
  } | null;
};

@Injectable()
export class CrossVerifyRepository {
  constructor(private readonly prisma: PrismaService) {}

  async loadDocumentsPair(
    sourceId: string,
    targetId: string,
  ): Promise<{
    source: CrossVerifyDocumentRecord | null;
    target: CrossVerifyDocumentRecord | null;
  }> {
    const [source, target] = await Promise.all([
      this.prisma.document.findUnique({
        where: { id: sourceId },
        include: {
          extractedInvoices: { orderBy: { createdAt: 'asc' } },
          content: { select: { sheetsJson: true } },
        },
      }),
      this.prisma.document.findUnique({
        where: { id: targetId },
        include: {
          extractedInvoices: { orderBy: { createdAt: 'asc' } },
          content: { select: { sheetsJson: true } },
        },
      }),
    ]);

    return { source, target };
  }

  async saveVerification(
    sourceDocumentId: string,
    targetDocumentId: string,
    evaluation: CrossVerifyEvaluationResult,
    durationMs: number,
  ): Promise<CrossVerification> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.crossVerification.create({
        data: {
          sourceDocumentId,
          targetDocumentId,
          verificationType: evaluation.verificationType,
          status: evaluation.status,
          matchScore: evaluation.matchScore,
          summary: evaluation.summary,
          discrepancies: evaluation.discrepancies as unknown as Prisma.InputJsonValue,
        },
      });

      const logMessage = `${evaluation.verificationType}: ${evaluation.status} — ${evaluation.summary}`;
      await tx.processingLog.createMany({
        data: [
          {
            documentId: sourceDocumentId,
            stage: ProcessingStage.CROSS_VERIFICATION,
            status: StageStatus.SUCCEEDED,
            durationMs,
            message: logMessage,
          },
          {
            documentId: targetDocumentId,
            stage: ProcessingStage.CROSS_VERIFICATION,
            status: StageStatus.SUCCEEDED,
            durationMs,
            message: logMessage,
          },
        ],
      });

      return created;
    });
  }

  async findMany(query: QueryCrossVerificationsDto) {
    const where: Prisma.CrossVerificationWhereInput = {
      ...(query.verificationType ? { verificationType: query.verificationType } : {}),
      ...(query.documentId
        ? {
            OR: [
              { sourceDocumentId: query.documentId },
              { targetDocumentId: query.documentId },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.crossVerification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          sourceDocument: {
            select: { id: true, originalFilename: true, documentType: true },
          },
          targetDocument: {
            select: { id: true, originalFilename: true, documentType: true },
          },
        },
      }),
      this.prisma.crossVerification.count({ where }),
    ]);

    return { items, total };
  }

  async findById(id: string) {
    return this.prisma.crossVerification.findUnique({
      where: { id },
      include: {
        sourceDocument: {
          select: { id: true, originalFilename: true, documentType: true },
        },
        targetDocument: {
          select: { id: true, originalFilename: true, documentType: true },
        },
      },
    });
  }
}
