import { Injectable } from '@nestjs/common';
import { DocumentStatus } from '@prisma/client';
import { DocumentPostProcessor, ParsedDocumentSummary } from '../queue/document-pipeline.types';
import { ValidationService } from './validation.service';

@Injectable()
export class ValidationPostProcessor implements DocumentPostProcessor {
  constructor(private readonly validationService: ValidationService) {}

  async run(parsed: ParsedDocumentSummary): Promise<DocumentStatus | void> {
    const summary = await this.validationService.validateDocument(parsed.documentId);
    if (summary.status === DocumentStatus.NEEDS_REVIEW) {
      return DocumentStatus.NEEDS_REVIEW;
    }
  }
}
