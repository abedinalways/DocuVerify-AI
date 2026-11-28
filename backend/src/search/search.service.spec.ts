import { AiExtractionService } from '../ai/ai-extraction.service';
import { SearchDocumentsDto } from './dto/search-documents.dto';
import { SearchRepository } from './search.repository';
import { SearchService } from './search.service';
import { SearchMode } from './search.types';

describe('SearchService', () => {
  const mockRepository = {
    searchKeyword: jest.fn(),
    searchSemantic: jest.fn(),
    getOverviewStats: jest.fn(),
  } as unknown as SearchRepository;

  const mockAiService = {
    embedQueryText: jest.fn(),
  } as unknown as AiExtractionService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses keyword mode without embedding when query text is empty', async () => {
    (mockRepository.searchKeyword as jest.Mock).mockResolvedValue({
      items: [],
      total: 0,
    });

    const service = new SearchService(mockRepository, mockAiService);
    const dto = new SearchDocumentsDto();
    dto.supplier = 'CareGuide';

    const result = await service.searchDocuments(dto);

    expect(result.mode).toBe(SearchMode.KEYWORD);
    expect(mockAiService.embedQueryText).not.toHaveBeenCalled();
    expect(mockRepository.searchKeyword).toHaveBeenCalledTimes(1);
  });

  it('runs semantic vector search in SEMANTIC mode', async () => {
    const queryVec = Array.from({ length: 768 }, () => 0.1);
    (mockAiService.embedQueryText as jest.Mock).mockResolvedValue(queryVec);
    (mockRepository.searchSemantic as jest.Mock).mockResolvedValue({
      items: [
        {
          documentId: 'doc-med',
          originalFilename: 'oxygen.pdf',
          documentType: 'PDF',
          status: 'COMPLETED',
          ocrConfidence: 1,
          pageCount: 1,
          createdAt: '2026-11-28T00:00:00.000Z',
          processedAt: '2026-11-28T00:00:01.000Z',
          score: 0.89,
          keywordScore: 0,
          semanticScore: 0.89,
          matchedSnippet: 'Oxygen Concentrator',
          issueCount: 0,
          invoices: [],
        },
      ],
      total: 1,
    });

    const service = new SearchService(mockRepository, mockAiService);
    const dto = new SearchDocumentsDto();
    dto.q = 'breathing machine';
    dto.mode = SearchMode.SEMANTIC;

    const result = await service.searchDocuments(dto);

    expect(result.mode).toBe(SearchMode.SEMANTIC);
    expect(result.items[0].documentId).toBe('doc-med');
    expect(mockRepository.searchSemantic).toHaveBeenCalledWith(dto, queryVec);
  });

  it('combines keyword and semantic search in HYBRID mode', async () => {
    const queryVec = Array.from({ length: 768 }, () => 0.2);
    (mockAiService.embedQueryText as jest.Mock).mockResolvedValue(queryVec);
    (mockRepository.searchKeyword as jest.Mock).mockResolvedValue({
      items: [
        {
          documentId: 'doc-1',
          originalFilename: 'inv1.pdf',
          documentType: 'PDF',
          status: 'COMPLETED',
          ocrConfidence: 1,
          pageCount: 1,
          createdAt: '2026-11-28T00:00:00.000Z',
          processedAt: null,
          score: 0.8,
          keywordScore: 0.8,
          semanticScore: 0,
          matchedSnippet: 'snippet',
          issueCount: 0,
          invoices: [],
        },
      ],
      total: 1,
    });
    (mockRepository.searchSemantic as jest.Mock).mockResolvedValue({
      items: [
        {
          documentId: 'doc-1',
          originalFilename: 'inv1.pdf',
          documentType: 'PDF',
          status: 'COMPLETED',
          ocrConfidence: 1,
          pageCount: 1,
          createdAt: '2026-11-28T00:00:00.000Z',
          processedAt: null,
          score: 0.9,
          keywordScore: 0,
          semanticScore: 0.9,
          matchedSnippet: 'snippet',
          issueCount: 0,
          invoices: [],
        },
      ],
      total: 1,
    });

    const service = new SearchService(mockRepository, mockAiService);
    const dto = new SearchDocumentsDto();
    dto.q = 'medical supplies';
    dto.mode = SearchMode.HYBRID;

    const result = await service.searchDocuments(dto);

    expect(result.mode).toBe(SearchMode.HYBRID);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].keywordScore).toBe(0.8);
    expect(result.items[0].semanticScore).toBe(0.9);
  });

  it('falls back to keyword search when embedding fails', async () => {
    (mockAiService.embedQueryText as jest.Mock).mockRejectedValue(new Error('rate limit'));
    (mockRepository.searchKeyword as jest.Mock).mockResolvedValue({
      items: [],
      total: 0,
    });

    const service = new SearchService(mockRepository, mockAiService);
    const dto = new SearchDocumentsDto();
    dto.q = 'CareGuide';
    dto.mode = SearchMode.HYBRID;

    const result = await service.searchDocuments(dto);

    expect(result.mode).toBe(SearchMode.KEYWORD);
    expect(result.warning).toContain('fell back to keyword search');
  });
});
