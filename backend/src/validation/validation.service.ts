import { Injectable, NotFoundException } from '@nestjs/common';
import {
  DocumentStatus,
  ProcessingStage,
  StageStatus,
  ValidationIssue,
  ValidationSeverity,
} from '@prisma/client';
import { DuplicateDetectionRule } from './rules/duplicate-detection.rule';
import { NumericConsistencyRule } from './rules/numeric-consistency.rule';
import { RequiredFieldsRule } from './rules/required-fields.rule';
import { ValidationRepository } from './validation.repository';
import { ValidationIssueDraft, ValidationRule } from './validation.types';

export interface DocumentValidationSummary {
  documentId: string;
  status: DocumentStatus;
  totalIssues: number;
  errorCount: number;
  warningCount: number;
  issues: ValidationIssue[];
}

@Injectable()
export class ValidationService {
  private readonly rules: ValidationRule[] = [
    new RequiredFieldsRule(),
    new NumericConsistencyRule(),
    new DuplicateDetectionRule(),
  ];

  constructor(private readonly repository: ValidationRepository) {}

  async validateDocument(documentId: string): Promise<DocumentValidationSummary> {
    const startedAt = Date.now();
    const data = await this.repository.loadValidationData(documentId);
    if (!data) {
      throw new NotFoundException(`Document '${documentId}' was not found.`);
    }

    await this.repository.appendLog({
      documentId,
      stage: ProcessingStage.VALIDATION,
      status: StageStatus.STARTED,
      message: `Running ${this.rules.length} validation rule sets.`,
    });

    const drafts: ValidationIssueDraft[] = [];
    for (const rule of this.rules) {
      drafts.push(...rule.evaluate(data));
    }

    const savedIssues = await this.repository.replaceValidationIssues(documentId, drafts);
    const requiresReview = savedIssues.length > 0;
    const nextStatus = requiresReview
      ? DocumentStatus.NEEDS_REVIEW
      : DocumentStatus.COMPLETED;

    const errorCount = savedIssues.filter(
      (issue) => issue.severity === ValidationSeverity.ERROR,
    ).length;
    const warningCount = savedIssues.filter(
      (issue) => issue.severity === ValidationSeverity.WARNING,
    ).length;

    await this.repository.appendLog({
      documentId,
      stage: ProcessingStage.VALIDATION,
      status: StageStatus.SUCCEEDED,
      durationMs: Date.now() - startedAt,
      message: requiresReview
        ? `Flagged for manual review (${errorCount} error(s), ${warningCount} warning(s)).`
        : 'All validation rules passed.',
    });

    return {
      documentId,
      status: nextStatus,
      totalIssues: savedIssues.length,
      errorCount,
      warningCount,
      issues: savedIssues,
    };
  }
}
