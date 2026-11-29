import { Injectable } from '@nestjs/common';
import { AiExtractionService } from '../ai/ai-extraction.service';
import { SearchDocumentsDto } from './dto/search-documents.dto';
import { combineHybridResults } from './search-ranker';
import { SearchRepository } from './search.repository';
import { SearchMode, SearchResponse } from './search.types';

const HYBRID_CANDIDATE_WINDOW = 50;

@Injectable()
export class SearchService {
  constructor(
    private readonly repository: SearchRepository,
    private readonly aiExtractionService: AiExtractionService,
  ) {}

  async searchDocuments(dto: SearchDocumentsDto): Promise<SearchResponse> {
    const queryText = dto.q?.trim() ?? '';

    if (!queryText || dto.mode === SearchMode.KEYWORD) {
      const { items, total } = await this.repository.searchKeyword(dto);
      return this.buildResponse(SearchMode.KEYWORD, queryText, items, total, dto);
    }

    let queryEmbedding: number[];
    try {
      queryEmbedding = await this.aiExtractionService.embedQueryText(queryText);
    } catch {
      const { items, total } = await this.repository.searchKeyword(dto);
      return this.buildResponse(
        SearchMode.KEYWORD,
        queryText,
        items,
        total,
        dto,
        'Semantic embedding unavailable; fell back to keyword search.',
      );
    }

    if (dto.mode === SearchMode.SEMANTIC) {
      const { items, total } = await this.repository.searchSemantic(dto, queryEmbedding);
      return this.buildResponse(SearchMode.SEMANTIC, queryText, items, total, dto);
    }

    const [keywordResult, semanticResult] = await Promise.all([
      this.repository.searchKeyword(dto, HYBRID_CANDIDATE_WINDOW, 0),
      this.repository.searchSemantic(dto, queryEmbedding, HYBRID_CANDIDATE_WINDOW, 0),
    ]);

    const combined = combineHybridResults(
      keywordResult.items,
      semanticResult.items,
      dto.page,
      dto.limit,
    );

    return this.buildResponse(
      SearchMode.HYBRID,
      queryText,
      combined.items,
      combined.total,
      dto,
    );
  }

  getOverviewStats() {
    return this.repository.getOverviewStats();
  }

  private buildResponse(
    mode: SearchMode,
    query: string,
    items: SearchResponse['items'],
    total: number,
    dto: SearchDocumentsDto,
    warning?: string,
  ): SearchResponse {
    return {
      mode,
      query,
      ...(warning ? { warning } : {}),
      items,
      pagination: {
        page: dto.page,
        limit: dto.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / dto.limit)),
      },
    };
  }
}
