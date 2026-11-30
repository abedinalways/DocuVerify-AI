import { ExtractionMethod } from '@prisma/client';
import { AiExtractionService } from './ai-extraction.service';
import { AiPostProcessor } from './ai-post-processor';

describe('AiPostProcessor', () => {
  const mockAiService = {
    processDocumentAi: jest.fn(),
  } as unknown as AiExtractionService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('delegates extraction and defers review status decisions to ValidationPostProcessor', async () => {
    (mockAiService.processDocumentAi as jest.Mock).mockResolvedValue({
      extractedCount: 0,
      hasUncertainExtraction: true,
      embedded: true,
    });

    const postProcessor = new AiPostProcessor(mockAiService);
    const status = await postProcessor.run({
      documentId: 'doc-1',
      filename: 'resume.pdf',
      rawText: 'Curriculum Vitae',
      pageCount: 2,
      extractionMethod: ExtractionMethod.DIGITAL_TEXT,
      pages: null,
      sheets: null,
      warnings: [],
    });

    expect(mockAiService.processDocumentAi).toHaveBeenCalledWith({
      documentId: 'doc-1',
      filename: 'resume.pdf',
      rawText: 'Curriculum Vitae',
      pages: null,
    });
    expect(status).toBeUndefined();
  });
});
