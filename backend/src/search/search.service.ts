import { Injectable } from '@nestjs/common';
import { SearchDocumentsDto } from './dto/search-documents.dto';
import { SearchRepository } from './search.repository';
import { SearchMode, SearchResponse } from './search.types';

@Injectable()
export class SearchService {
  constructor(private readonly repository: SearchRepository) {}

  async searchDocuments(dto: SearchDocumentsDto): Promise<SearchResponse> {
    const queryText = dto.q?.trim() ?? '';
    const { items, total } = await this.repository.searchKeyword(dto);

    return {
      mode: SearchMode.KEYWORD,
      query: queryText,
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
