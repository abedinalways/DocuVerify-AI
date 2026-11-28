import { Module } from '@nestjs/common';
import { ManualCorrectionService } from './manual-correction.service';
import { ValidationController } from './validation.controller';
import { ValidationPostProcessor } from './validation-post-processor';
import { ValidationRepository } from './validation.repository';
import { ValidationService } from './validation.service';

@Module({
  controllers: [ValidationController],
  providers: [
    ValidationRepository,
    ValidationService,
    ManualCorrectionService,
    ValidationPostProcessor,
  ],
  exports: [
    ValidationRepository,
    ValidationService,
    ManualCorrectionService,
    ValidationPostProcessor,
  ],
})
export class ValidationModule {}
