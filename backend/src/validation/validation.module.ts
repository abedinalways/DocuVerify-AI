import { Module } from '@nestjs/common';
import { ValidationPostProcessor } from './validation-post-processor';
import { ValidationRepository } from './validation.repository';
import { ValidationService } from './validation.service';

@Module({
  providers: [ValidationRepository, ValidationService, ValidationPostProcessor],
  exports: [ValidationRepository, ValidationService, ValidationPostProcessor],
})
export class ValidationModule {}
