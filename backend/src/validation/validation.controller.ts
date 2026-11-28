import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CorrectInvoiceDto } from './dto/correct-invoice.dto';
import { ResolveIssueDto } from './dto/resolve-issue.dto';
import { ManualCorrectionService } from './manual-correction.service';
import { ValidationService } from './validation.service';

@Controller()
export class ValidationController {
  constructor(
    private readonly validationService: ValidationService,
    private readonly manualCorrectionService: ManualCorrectionService,
  ) {}

  @Get('documents/:id/validation')
  getValidationIssues(@Param('id', ParseUUIDPipe) id: string) {
    return this.manualCorrectionService.getDocumentValidation(id);
  }

  @Post('documents/:id/validate')
  validateDocument(@Param('id', ParseUUIDPipe) id: string) {
    return this.validationService.validateDocument(id);
  }

  @Patch('documents/:id/invoices/:invoiceId')
  correctInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() dto: CorrectInvoiceDto,
  ) {
    return this.manualCorrectionService.applyManualCorrection(id, invoiceId, dto);
  }

  @Patch('validation-issues/:issueId')
  updateIssueStatus(
    @Param('issueId', ParseUUIDPipe) issueId: string,
    @Body() dto: ResolveIssueDto,
  ) {
    return this.manualCorrectionService.updateIssueStatus(issueId, dto);
  }
}
