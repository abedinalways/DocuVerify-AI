import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AiPostProcessor } from '../ai/ai-post-processor';
import { DocProcessorModule } from '../doc-processor/doc-processor.module';
import { DocumentsModule } from '../documents/documents.module';
import { StorageModule } from '../storage/storage.module';
import { ValidationModule } from '../validation/validation.module';
import { ValidationPostProcessor } from '../validation/validation-post-processor';
import { DOCUMENT_POST_PROCESSORS } from './document-pipeline.types';
import { DocumentProcessingProcessor } from './document-processing.processor';
import { DOCUMENT_PROCESSING_QUEUE } from './queue.constants';

@Module({
  imports: [
    BullModule.registerQueue({
      name: DOCUMENT_PROCESSING_QUEUE,
    }),
    DocumentsModule,
    StorageModule,
    DocProcessorModule,
    AiModule,
    ValidationModule,
  ],
  providers: [
    DocumentProcessingProcessor,
    {
      provide: DOCUMENT_POST_PROCESSORS,
      inject: [AiPostProcessor, ValidationPostProcessor],
      useFactory: (
        aiPostProcessor: AiPostProcessor,
        validationPostProcessor: ValidationPostProcessor,
      ) => [aiPostProcessor, validationPostProcessor],
    },
  ],
})
export class QueueWorkerModule {}
