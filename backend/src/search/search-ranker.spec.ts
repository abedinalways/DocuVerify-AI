import { combineHybridResults } from './search-ranker';
import { SearchResultItem } from './search.types';

function makeItem(id: string, keywordScore = 0, semanticScore = 0): SearchResultItem {
  return {
    documentId: id,
    originalFilename: `${id}.pdf`,
    documentType: 'PDF',
    status: 'COMPLETED',
    ocrConfidence: 0.99,
    pageCount: 1,
    createdAt: '2026-11-28T00:00:00.000Z',
    processedAt: '2026-11-28T00:00:02.000Z',
    score: Math.max(keywordScore, semanticScore),
    keywordScore,
    semanticScore,
    matchedSnippet: `Snippet for ${id}`,
    issueCount: 0,
    invoices: [],
  };
}

describe('combineHybridResults', () => {
  it('boosts documents matched by both keyword and semantic rankings using RRF', () => {
    const keywordItems = [makeItem('doc-a', 0.9, 0), makeItem('doc-shared', 0.7, 0)];
    const semanticItems = [makeItem('doc-b', 0, 0.95), makeItem('doc-shared', 0, 0.88)];

    const combined = combineHybridResults(keywordItems, semanticItems, 1, 10);

    expect(combined.total).toBe(3);
    expect(combined.items[0].documentId).toBe('doc-shared');
    expect(combined.items[0].keywordScore).toBe(0.7);
    expect(combined.items[0].semanticScore).toBe(0.88);
  });
});
