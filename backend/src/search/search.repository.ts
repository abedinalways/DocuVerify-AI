import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { SearchDocumentsDto } from './dto/search-documents.dto';
import { SearchInvoicePreview, SearchResultItem } from './search.types';

export interface RawKeywordRow {
  document_id: string;
  original_filename: string;
  document_type: string;
  status: string;
  ocr_confidence: number | null;
  page_count: number | null;
  created_at: Date;
  processed_at: Date | null;
  raw_text: string | null;
  keyword_score: number;
}

export interface RawSemanticRow {
  document_id: string;
  original_filename: string;
  document_type: string;
  status: string;
  ocr_confidence: number | null;
  page_count: number | null;
  created_at: Date;
  processed_at: Date | null;
  raw_text: string | null;
  semantic_score: number;
}

const MIN_SEMANTIC_SIMILARITY = 0.25;

@Injectable()
export class SearchRepository {
  constructor(private readonly prisma: PrismaService) {}

  async searchKeyword(
    dto: SearchDocumentsDto,
    limitOverride?: number,
    offsetOverride?: number,
  ): Promise<{ items: SearchResultItem[]; total: number }> {
    const queryText = dto.q?.trim() ?? '';
    const whereSql = this.buildFilterWhereClause(dto, queryText);
    const rankExpr = queryText
      ? Prisma.sql`
          GREATEST(
            ts_rank(to_tsvector('english', coalesce(dc.raw_text, '')), plainto_tsquery('english', ${queryText})),
            CASE
              WHEN d.original_filename ILIKE ${`%${queryText}%`} THEN 0.6
              WHEN EXISTS (
                SELECT 1 FROM extracted_invoices ei_m
                WHERE ei_m.document_id = d.id
                  AND (
                    ei_m.invoice_number ILIKE ${`%${queryText}%`}
                    OR ei_m.supplier_name ILIKE ${`%${queryText}%`}
                  )
              ) THEN 0.8
              WHEN coalesce(dc.raw_text, '') ILIKE ${`%${queryText}%`} THEN 0.4
              ELSE 0.0
            END
          )::float8
        `
      : Prisma.sql`1.0::float8`;

    const take = limitOverride ?? dto.limit;
    const skip = offsetOverride ?? (dto.page - 1) * dto.limit;

    const [rows, countRows] = await Promise.all([
      this.prisma.$queryRaw<RawKeywordRow[]>`
        SELECT
          d.id AS document_id,
          d.original_filename,
          d.document_type::text AS document_type,
          d.status::text AS status,
          d.ocr_confidence,
          d.page_count,
          d.created_at,
          d.processed_at,
          dc.raw_text,
          ${rankExpr} AS keyword_score
        FROM documents d
        LEFT JOIN document_contents dc ON dc.document_id = d.id
        WHERE ${whereSql}
        ORDER BY keyword_score DESC, d.created_at DESC
        LIMIT ${take}
        OFFSET ${skip}
      `,
      this.prisma.$queryRaw<Array<{ total: bigint }>>`
        SELECT COUNT(*)::bigint AS total
        FROM documents d
        LEFT JOIN document_contents dc ON dc.document_id = d.id
        WHERE ${whereSql}
      `,
    ]);

    const total = Number(countRows[0]?.total ?? 0n);
    const items = await this.hydrateSearchItems(rows, queryText);
    return { items, total };
  }

  async searchSemantic(
    dto: SearchDocumentsDto,
    queryEmbedding: number[],
    limitOverride?: number,
    offsetOverride?: number,
  ): Promise<{ items: SearchResultItem[]; total: number }> {
    if (queryEmbedding.length === 0 || !queryEmbedding.every((val) => Number.isFinite(val))) {
      return { items: [], total: 0 };
    }

    const vectorLiteral = `[${queryEmbedding.join(',')}]`;
    const whereSql = this.buildFilterWhereClause(dto, '');
    const take = limitOverride ?? dto.limit;
    const skip = offsetOverride ?? (dto.page - 1) * dto.limit;

    const [rows, countRows] = await Promise.all([
      this.prisma.$queryRaw<RawSemanticRow[]>`
        SELECT
          d.id AS document_id,
          d.original_filename,
          d.document_type::text AS document_type,
          d.status::text AS status,
          d.ocr_confidence,
          d.page_count,
          d.created_at,
          d.processed_at,
          dc.raw_text,
          (1 - (dc.embedding <=> ${vectorLiteral}::vector))::float8 AS semantic_score
        FROM documents d
        INNER JOIN document_contents dc ON dc.document_id = d.id
        WHERE dc.embedding IS NOT NULL
          AND (1 - (dc.embedding <=> ${vectorLiteral}::vector)) >= ${MIN_SEMANTIC_SIMILARITY}
          AND ${whereSql}
        ORDER BY dc.embedding <=> ${vectorLiteral}::vector ASC
        LIMIT ${take}
        OFFSET ${skip}
      `,
      this.prisma.$queryRaw<Array<{ total: bigint }>>`
        SELECT COUNT(*)::bigint AS total
        FROM documents d
        INNER JOIN document_contents dc ON dc.document_id = d.id
        WHERE dc.embedding IS NOT NULL
          AND (1 - (dc.embedding <=> ${vectorLiteral}::vector)) >= ${MIN_SEMANTIC_SIMILARITY}
          AND ${whereSql}
      `,
    ]);

    const total = Number(countRows[0]?.total ?? 0n);
    const items = await this.hydrateSearchItems(rows, dto.q?.trim() ?? '');
    return { items, total };
  }

  async getOverviewStats() {
    const [
      statusGroups,
      typeGroups,
      invoiceCount,
      openIssuesCount,
      crossVerifyCount,
      avgTiming,
    ] = await Promise.all([
      this.prisma.document.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      this.prisma.document.groupBy({
        by: ['documentType'],
        _count: { id: true },
      }),
      this.prisma.extractedInvoice.count(),
      this.prisma.validationIssue.count({ where: { status: 'OPEN' } }),
      this.prisma.crossVerification.count(),
      this.prisma.document.aggregate({
        _avg: { processingTimeMs: true },
        where: { processingTimeMs: { not: null } },
      }),
    ]);

    const byStatus: Record<string, number> = {};
    let totalDocuments = 0;
    for (const row of statusGroups) {
      byStatus[row.status] = row._count.id;
      totalDocuments += row._count.id;
    }

    const byType: Record<string, number> = {};
    for (const row of typeGroups) {
      byType[row.documentType] = row._count.id;
    }

    return {
      totalDocuments,
      byStatus,
      byType,
      totalExtractedInvoices: invoiceCount,
      openValidationIssues: openIssuesCount,
      crossVerificationsCount: crossVerifyCount,
      avgProcessingTimeMs: avgTiming._avg.processingTimeMs
        ? Math.round(avgTiming._avg.processingTimeMs)
        : null,
    };
  }

  protected buildFilterWhereClause(dto: SearchDocumentsDto, queryText: string): Prisma.Sql {
    const conditions: Prisma.Sql[] = [Prisma.sql`1 = 1`];

    if (dto.status) {
      conditions.push(Prisma.sql`d.status = ${dto.status}::"DocumentStatus"`);
    }

    if (dto.documentType) {
      conditions.push(Prisma.sql`d.document_type = ${dto.documentType}::"DocumentType"`);
    }

    if (dto.supplier?.trim()) {
      const pattern = `%${dto.supplier.trim()}%`;
      conditions.push(Prisma.sql`
        EXISTS (
          SELECT 1 FROM extracted_invoices ei
          WHERE ei.document_id = d.id AND ei.supplier_name ILIKE ${pattern}
        )
      `);
    }

    if (dto.invoiceNumber?.trim()) {
      const pattern = `%${dto.invoiceNumber.trim()}%`;
      conditions.push(Prisma.sql`
        EXISTS (
          SELECT 1 FROM extracted_invoices ei
          WHERE ei.document_id = d.id AND ei.invoice_number ILIKE ${pattern}
        )
      `);
    }

    if (dto.dateFrom) {
      conditions.push(Prisma.sql`
        EXISTS (
          SELECT 1 FROM extracted_invoices ei
          WHERE ei.document_id = d.id AND ei.invoice_date >= ${dto.dateFrom}::date
        )
      `);
    }

    if (dto.dateTo) {
      conditions.push(Prisma.sql`
        EXISTS (
          SELECT 1 FROM extracted_invoices ei
          WHERE ei.document_id = d.id AND ei.invoice_date <= ${dto.dateTo}::date
        )
      `);
    }

    if (dto.minTotal !== undefined) {
      conditions.push(Prisma.sql`
        EXISTS (
          SELECT 1 FROM extracted_invoices ei
          WHERE ei.document_id = d.id AND ei.total >= ${dto.minTotal}::numeric
        )
      `);
    }

    if (dto.maxTotal !== undefined) {
      conditions.push(Prisma.sql`
        EXISTS (
          SELECT 1 FROM extracted_invoices ei
          WHERE ei.document_id = d.id AND ei.total <= ${dto.maxTotal}::numeric
        )
      `);
    }

    if (queryText) {
      const likePattern = `%${queryText}%`;
      conditions.push(Prisma.sql`
        (
          to_tsvector('english', coalesce(dc.raw_text, '')) @@ plainto_tsquery('english', ${queryText})
          OR d.original_filename ILIKE ${likePattern}
          OR coalesce(dc.raw_text, '') ILIKE ${likePattern}
          OR EXISTS (
            SELECT 1 FROM extracted_invoices ei
            WHERE ei.document_id = d.id
              AND (
                ei.invoice_number ILIKE ${likePattern}
                OR ei.supplier_name ILIKE ${likePattern}
                OR ei.customer_name ILIKE ${likePattern}
              )
          )
        )
      `);
    }

    return Prisma.join(conditions, ' AND ');
  }

  protected async hydrateSearchItems(
    rows: Array<Omit<RawKeywordRow, 'keyword_score'> & { keyword_score?: number; semantic_score?: number }>,
    queryText: string,
  ): Promise<SearchResultItem[]> {
    if (rows.length === 0) {
      return [];
    }

    const docIds = rows.map((row) => row.document_id);
    const [invoices, issueCounts] = await Promise.all([
      this.prisma.extractedInvoice.findMany({
        where: { documentId: { in: docIds } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          documentId: true,
          invoiceNumber: true,
          invoiceDate: true,
          supplierName: true,
          customerName: true,
          currency: true,
          total: true,
        },
      }),
      this.prisma.validationIssue.groupBy({
        by: ['documentId'],
        where: { documentId: { in: docIds }, status: 'OPEN' },
        _count: { id: true },
      }),
    ]);

    const invoicesByDoc = new Map<string, SearchInvoicePreview[]>();
    for (const inv of invoices) {
      const list = invoicesByDoc.get(inv.documentId) ?? [];
      list.push({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate ? inv.invoiceDate.toISOString().slice(0, 10) : null,
        supplierName: inv.supplierName,
        customerName: inv.customerName,
        currency: inv.currency,
        total: inv.total !== null ? Number(inv.total) : null,
      });
      invoicesByDoc.set(inv.documentId, list);
    }

    const issueCountByDoc = new Map<string, number>();
    for (const row of issueCounts) {
      issueCountByDoc.set(row.documentId, row._count.id);
    }

    return rows.map((row) => {
      const keywordScore = Number((row.keyword_score ?? 0).toFixed(4));
      const semanticScore = Number((row.semantic_score ?? 0).toFixed(4));
      const score = Math.max(keywordScore, semanticScore);

      return {
        documentId: row.document_id,
        originalFilename: row.original_filename,
        documentType: row.document_type,
        status: row.status,
        ocrConfidence: row.ocr_confidence,
        pageCount: row.page_count,
        createdAt: new Date(row.created_at).toISOString(),
        processedAt: row.processed_at ? new Date(row.processed_at).toISOString() : null,
        score,
        keywordScore,
        semanticScore,
        matchedSnippet: this.extractSnippet(row.raw_text, queryText),
        issueCount: issueCountByDoc.get(row.document_id) ?? 0,
        invoices: invoicesByDoc.get(row.document_id) ?? [],
      };
    });
  }

  private extractSnippet(rawText: string | null, queryText: string): string | null {
    if (!rawText) {
      return null;
    }

    const compact = rawText.replace(/\s+/g, ' ').trim();
    if (!compact) {
      return null;
    }

    if (!queryText) {
      return compact.length > 220 ? `${compact.slice(0, 220)}...` : compact;
    }

    const idx = compact.toLowerCase().indexOf(queryText.toLowerCase());
    if (idx === -1) {
      return compact.length > 220 ? `${compact.slice(0, 220)}...` : compact;
    }

    const start = Math.max(0, idx - 80);
    const end = Math.min(compact.length, idx + queryText.length + 140);
    const prefix = start > 0 ? '...' : '';
    const suffix = end < compact.length ? '...' : '';
    return `${prefix}${compact.slice(start, end)}${suffix}`;
  }
}
