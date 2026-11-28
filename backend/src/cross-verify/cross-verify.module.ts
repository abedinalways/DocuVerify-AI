import { Module } from '@nestjs/common';
import { CrossVerifyController } from './cross-verify.controller';
import { CrossVerifyMatcher } from './cross-verify.matcher';
import { CrossVerifyRepository } from './cross-verify.repository';
import { CrossVerifyService } from './cross-verify.service';

@Module({
  controllers: [CrossVerifyController],
  providers: [CrossVerifyRepository, CrossVerifyMatcher, CrossVerifyService],
  exports: [CrossVerifyService],
})
export class CrossVerifyModule {}
