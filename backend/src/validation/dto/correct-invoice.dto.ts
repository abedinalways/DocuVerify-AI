import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class CorrectLineItemDto {
  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsString()
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsNumber()
  quantity?: number | null;

  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsNumber()
  unitPrice?: number | null;

  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsNumber()
  amount?: number | null;

  @IsOptional()
  @IsBoolean()
  uncertain?: boolean;
}

export class CorrectInvoiceDto {
  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsString()
  invoiceNumber?: string | null;

  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'invoiceDate must be formatted as YYYY-MM-DD.',
  })
  invoiceDate?: string | null;

  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsString()
  supplierName?: string | null;

  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsString()
  customerName?: string | null;

  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsString()
  currency?: string | null;

  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsNumber()
  subtotal?: number | null;

  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsNumber()
  tax?: number | null;

  @IsOptional()
  @ValidateIf((_, val) => val !== null)
  @IsNumber()
  total?: number | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CorrectLineItemDto)
  lineItems?: CorrectLineItemDto[];

  @IsOptional()
  @IsString()
  correctedBy?: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
