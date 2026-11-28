import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CrossVerifyService } from './cross-verify.service';
import {
  CreateCrossVerificationDto,
  QueryCrossVerificationsDto,
} from './dto/cross-verify.dto';

@Controller('cross-verify')
export class CrossVerifyController {
  constructor(private readonly crossVerifyService: CrossVerifyService) {}

  @Post()
  runCrossVerification(@Body() dto: CreateCrossVerificationDto) {
    return this.crossVerifyService.verifyDocuments(dto);
  }

  @Get()
  listCrossVerifications(@Query() query: QueryCrossVerificationsDto) {
    return this.crossVerifyService.listVerifications(query);
  }

  @Get(':id')
  getCrossVerification(@Param('id', ParseUUIDPipe) id: string) {
    return this.crossVerifyService.getVerificationById(id);
  }
}
