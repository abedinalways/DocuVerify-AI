import { Injectable } from '@nestjs/common';
import {
  Document,
  DocumentStatus,
  ExtractedInvoice,
  Prisma,
  ProcessingStage,
  StageStatus,
  ValidationIssue,
  ValidationStatus,
} from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import {
  DuplicateFileReference,
  DuplicateInvoiceReference,
  ValidationIssueDraft,
} from './validation.types';

export interface DocumentValidationData {
  document: Document;
  invoices: ExtractedInvoice[];
  duplicateFile: DuplicateFileReference | null;
  duplicateInvoicesById: Map<string, DuplicateInvoiceReference[]>;
}

@Injectable()
export class ValidationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async loadValidationData(documentId: string): Promise<DocumentValidationData | null> {
    const document = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: {
        extractedInvoices: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!document) {
      return null;
    }

    const duplicateFile = document.sha256Hash
      ? await this.prisma.document.findFirst({
          where: {
            sha256Hash: document.sha256Hash,
            id: { not: document.id },
            createdAt: { lt: document.createdAt },
          },
          select: {
            id: true,
            originalFilename: true,
          },
          orderBy: { createdAt: 'asc' },
        })
      : null;

    const duplicateInvoicesById = new Map<string, DuplicateInvoiceReference[]>();
    if (document.documentType === 'SPREADSHEET') {
      return {
        document,
        invoices: document.extractedInvoices,
        duplicateFile,
        duplicateInvoicesById,
      };
    }

    for (const invoice of document.extractedInvoices) {
      if (!invoice.invoiceNumber) {
        continue;
      }

      const matches = await this.prisma.extractedInvoice.findMany({
        where: {
          documentId: { not: document.id },
          document: {
            documentType: { not: 'SPREADSHEET' },
          },
          invoiceNumber: {
            equals: invoice.invoiceNumber,
            mode: 'insensitive',
          },
          ...(invoice.supplierName
            ? {
                supplierName: {
                  equals: invoice.supplierName,
                  mode: 'insensitive',
                },
              }
            : {}),
        },
        select: {
          id: true,
          documentId: true,
          invoiceNumber: true,
          supplierName: true,
          document: {
            select: {
              originalFilename: true,
            },
          },
        },
        take: 5,
      });

      if (matches.length > 0) {
        duplicateInvoicesById.set(invoice.id, matches);
      }
    }

    return {
      document,
      invoices: document.extractedInvoices,
      duplicateFile,
      duplicateInvoicesById,
    };
  }

  async replaceValidationIssues(
    documentId: string,
    drafts: ValidationIssueDraft[],
  ): Promise<ValidationIssue[]> {
    return this.prisma.$transaction(async (tx) => {
      await tx.validationIssue.deleteMany({
        where: {
          documentId,
          status: ValidationStatus.OPEN,
        },
      });

      const ignoredIssues = await tx.validationIssue.findMany({
        where: {
          documentId,
          status: ValidationStatus.IGNORED,
        },
        select: {
          ruleCode: true,
          extractedInvoiceId: true,
          fieldName: true,
        },
      });

      const ignoredKeys = new Set(
        ignoredIssues.map(
          (item) => `${item.ruleCode}::${item.extractedInvoiceId ?? ''}::${item.fieldName ?? ''}`,
        ),
      );

      const created: ValidationIssue[] = [];
      for (const draft of drafts) {
        const key = `${draft.ruleCode}::${draft.extractedInvoiceId ?? ''}::${draft.fieldName ?? ''}`;
        if (ignoredKeys.has(key)) {
          continue;
        }

        const issue = await tx.validationIssue.create({
          data: {
            documentId,
            extractedInvoiceId: draft.extractedInvoiceId ?? null,
            ruleCode: draft.ruleCode,
            fieldName: draft.fieldName ?? null,
            severity: draft.severity,
            status: ValidationStatus.OPEN,
            expectedValue: draft.expectedValue ?? null,
            actualValue: draft.actualValue ?? null,
            message: draft.message,
          },
        });
        created.push(issue);
      }

      const nextStatus =
        created.length > 0 ? DocumentStatus.NEEDS_REVIEW : DocumentStatus.COMPLETED;

      await tx.document.update({
        where: { id: documentId },
        data: { status: nextStatus },
      });

      return created;
    });
  }

  async findIssuesByDocument(documentId: string): Promise<ValidationIssue[]> {
    return this.prisma.validationIssue.findMany({
      where: { documentId },
      orderBy: [{ status: 'asc' }, { severity: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async findIssueById(issueId: string): Promise<ValidationIssue | null> {
    return this.prisma.validationIssue.findUnique({
      where: { id: issueId },
    });
  }

  async updateIssueStatus(issueId: string, status: ValidationStatus): Promise<ValidationIssue> {
    return this.prisma.validationIssue.update({
      where: { id: issueId },
      data: {
        status,
        resolvedAt: status === ValidationStatus.OPEN ? null : new Date(),
      },
    });
  }

  async countOpenIssues(documentId: string): Promise<number> {
    return this.prisma.validationIssue.count({
      where: {
        documentId,
        status: ValidationStatus.OPEN,
      },
    });
  }

  async updateDocumentStatus(documentId: string, status: DocumentStatus): Promise<void> {
    await this.prisma.document.update({
      where: { id: documentId },
      data: { status },
    });
  }

  async appendLog(input: {
    documentId: string;
    stage: ProcessingStage;
    status: StageStatus;
    durationMs?: number;
    message?: string;
    metadata?: Prisma.InputJsonValue;
  }): Promise<void> {
    await this.prisma.processingLog.create({
      data: {
        documentId: input.documentId,
        stage: input.stage,
        status: input.status,
        durationMs: input.durationMs,
        message: input.message,
        metadata: input.metadata,
      },
    });
  }
}
