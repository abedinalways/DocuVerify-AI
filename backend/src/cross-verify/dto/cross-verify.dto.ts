import { CrossVerifyType } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class CreateCrossVerificationDto {
  @IsUUID()
  sourceDocumentId!: string;

  @IsUUID()
  targetDocumentId!: string;
}

export class QueryCrossVerificationsDto {
  @IsOptional()
  @IsUUID()
  documentId?: string;

  @IsOptional()
  @IsEnum(CrossVerifyType)
  verificationType?: CrossVerifyType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}
