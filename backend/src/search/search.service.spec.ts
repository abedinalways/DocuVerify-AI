import { SearchDocumentsDto } from './dto/search-documents.dto';
import { SearchRepository } from './search.repository';
import { SearchService } from './search.service';
import { SearchMode } from './search.types';

describe('SearchService', () => {
  const mockRepository = {
    searchKeyword: jest.fn(),
  } as unknown as SearchRepository;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('delegates keyword and filter search and builds pagination', async () => {
    (mockRepository.searchKeyword as jest.Mock).mockResolvedValue({
      items: [
        {
          documentId: 'doc-1',
          originalFilename: 'medical_invoice.pdf',
          documentType: 'PDF',
          status: 'COMPLETED',
          ocrConfidence: 0.98,
          pageCount: 2,
          createdAt: '2026-11-28T00:00:00.000Z',
          processedAt: '2026-11-28T00:00:05.000Z',
          score: 0.8,
          keywordScore: 0.8,
          semanticScore: 0,
          matchedSnippet: '...Medical Oxygen...',
          issueCount: 0,
          invoices: [],
        },
      ],
      total: 1,
    });

    const service = new SearchService(mockRepository);
    const dto = new SearchDocumentsDto();
    dto.q = '  Medical  ';
    dto.page = 1;
    dto.limit = 10;

    const result = await service.searchDocuments(dto);

    expect(result.mode).toBe(SearchMode.KEYWORD);
    expect(result.query).toBe('Medical');
    expect(result.items).toHaveLength(1);
    expect(result.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
  });
});
