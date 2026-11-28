import { SearchResultItem } from './search.types';

const RRF_K = 60;

export function combineHybridResults(
  keywordItems: SearchResultItem[],
  semanticItems: SearchResultItem[],
  page: number,
  limit: number,
): { items: SearchResultItem[]; total: number } {
  const merged = new Map<string, SearchResultItem>();

  keywordItems.forEach((item, index) => {
    const rrfScore = 1 / (RRF_K + index + 1);
    merged.set(item.documentId, {
      ...item,
      score: rrfScore,
    });
  });

  semanticItems.forEach((item, index) => {
    const rrfScore = 1 / (RRF_K + index + 1);
    const existing = merged.get(item.documentId);

    if (existing) {
      merged.set(item.documentId, {
        ...existing,
        semanticScore: item.semanticScore,
        matchedSnippet: existing.matchedSnippet ?? item.matchedSnippet,
        score: existing.score + rrfScore,
      });
    } else {
      merged.set(item.documentId, {
        ...item,
        score: rrfScore,
      });
    }
  });

  const ranked = Array.from(merged.values())
    .sort((a, b) => b.score - a.score)
    .map((item) => ({
      ...item,
      score: Number(item.score.toFixed(6)),
    }));

  const start = (page - 1) * limit;
  return {
    items: ranked.slice(start, start + limit),
    total: ranked.length,
  };
}
