import { ValidationStatus } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class ResolveIssueDto {
  @IsEnum(ValidationStatus)
  status!: ValidationStatus;
}
