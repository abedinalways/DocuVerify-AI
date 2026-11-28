import { CrossVerifyStatus, CrossVerifyType, ExtractedInvoice } from '@prisma/client';
import { DocProcessorSheet } from '../doc-processor/doc-processor.types';
import { NUMERIC_TOLERANCE, decimalToFiniteNumber } from '../validation/validation.types';
import {
  CrossVerifyDiscrepancy,
  CrossVerifyEvaluationResult,
  NormalizedComparisonRecord,
} from './cross-verify.types';

const INVOICE_NO_ALIASES = ['invoicenumber', 'invoiceno', 'invno', 'invoice', 'invoiceid', 'billno'];
const SUPPLIER_ALIASES = ['suppliername', 'supplier', 'vendorname', 'vendor', 'seller', 'from'];
const CUSTOMER_ALIASES = ['customername', 'customer', 'clientname', 'client', 'buyer', 'to'];
const DATE_ALIASES = ['invoicedate', 'date', 'billdate', 'issueddate'];
const CURRENCY_ALIASES = ['currency', 'curr'];
const SUBTOTAL_ALIASES = ['subtotal', 'netamount', 'amountbeforetax'];
const TAX_ALIASES = ['tax', 'vat', 'gst', 'taxamount'];
const TOTAL_ALIASES = ['total', 'grandtotal', 'totalamount', 'invoiceamount', 'amount'];

export class CrossVerifyMatcher {
  fromExtractedInvoices(invoices: ExtractedInvoice[], labelPrefix: string): NormalizedComparisonRecord[] {
    return invoices.map((inv, idx) => ({
      invoiceNumber: this.cleanText(inv.invoiceNumber),
      supplierName: this.cleanText(inv.supplierName),
      customerName: this.cleanText(inv.customerName),
      invoiceDate: inv.invoiceDate ? inv.invoiceDate.toISOString().slice(0, 10) : this.cleanText(inv.rawInvoiceDate),
      currency: this.cleanText(inv.currency),
      subtotal: decimalToFiniteNumber(inv.subtotal),
      tax: decimalToFiniteNumber(inv.tax),
      total: decimalToFiniteNumber(inv.total),
      sourceLabel: `${labelPrefix} #${idx + 1}`,
    }));
  }

  fromSpreadsheetData(
    sheetsJson: unknown,
    fallbackInvoices: ExtractedInvoice[],
    labelPrefix: string,
  ): NormalizedComparisonRecord[] {
    const sheets = Array.isArray(sheetsJson) ? (sheetsJson as DocProcessorSheet[]) : [];
    const records: NormalizedComparisonRecord[] = [];

    for (const sheet of sheets) {
      if (!Array.isArray(sheet.rows)) {
        continue;
      }

      sheet.rows.forEach((row, rowIdx) => {
        if (!row || typeof row !== 'object') {
          return;
        }
        const normalizedRow = this.mapSpreadsheetRow(
          row,
          `${labelPrefix} [${sheet.sheet_name} row ${rowIdx + 1}]`,
        );
        if (normalizedRow) {
          records.push(normalizedRow);
        }
      });
    }

    if (records.length > 0) {
      return records;
    }

    return this.fromExtractedInvoices(fallbackInvoices, labelPrefix);
  }

  evaluate(
    sourceRecords: NormalizedComparisonRecord[],
    targetRecords: NormalizedComparisonRecord[],
    verificationType: CrossVerifyType,
  ): CrossVerifyEvaluationResult {
    if (sourceRecords.length === 0 || targetRecords.length === 0) {
      return {
        verificationType,
        status: CrossVerifyStatus.ERROR,
        matchScore: 0,
        summary: 'Unable to compare because one or both documents contain no structured invoice records.',
        discrepancies: [],
      };
    }

    const pairs = this.pairRecords(sourceRecords, targetRecords);
    const discrepancies: CrossVerifyDiscrepancy[] = [];
    let totalChecks = 0;
    let matchedChecks = 0;

    for (const pair of pairs) {
      if (pair.source && !pair.target) {
        totalChecks += 1;
        discrepancies.push({
          invoiceNumber: pair.source.invoiceNumber,
          field: 'invoice',
          sourceValue: pair.source.invoiceNumber ?? pair.source.sourceLabel,
          targetValue: null,
          difference: null,
          status: 'MISSING_IN_TARGET',
          message: `Invoice '${pair.source.invoiceNumber ?? pair.source.sourceLabel}' was not found in the target document.`,
        });
        continue;
      }

      if (!pair.source && pair.target) {
        totalChecks += 1;
        discrepancies.push({
          invoiceNumber: pair.target.invoiceNumber,
          field: 'invoice',
          sourceValue: null,
          targetValue: pair.target.invoiceNumber ?? pair.target.sourceLabel,
          difference: null,
          status: 'MISSING_IN_SOURCE',
          message: `Invoice '${pair.target.invoiceNumber ?? pair.target.sourceLabel}' exists in target but is missing from source.`,
        });
        continue;
      }

      if (pair.source && pair.target) {
        const pairOutcome = this.comparePair(pair.source, pair.target);
        totalChecks += pairOutcome.checks;
        matchedChecks += pairOutcome.matched;
        discrepancies.push(...pairOutcome.discrepancies);
      }
    }

    const matchScore = totalChecks > 0 ? Number((matchedChecks / totalChecks).toFixed(4)) : 0;
    let status: CrossVerifyStatus = CrossVerifyStatus.MISMATCH;
    if (discrepancies.length === 0 && totalChecks > 0) {
      status = CrossVerifyStatus.MATCHED;
    } else if (matchedChecks > 0 && matchScore >= 0.5) {
      status = CrossVerifyStatus.PARTIAL_MATCH;
    }

    const summary =
      discrepancies.length === 0
        ? `All ${totalChecks} checked field(s) matched across both documents.`
        : `Found ${discrepancies.length} discrepancy(ies) across ${totalChecks} checked field(s) (match score ${(matchScore * 100).toFixed(1)}%).`;

    return {
      verificationType,
      status,
      matchScore,
      summary,
      discrepancies,
    };
  }

  private pairRecords(
    sources: NormalizedComparisonRecord[],
    targets: NormalizedComparisonRecord[],
  ): Array<{ source?: NormalizedComparisonRecord; target?: NormalizedComparisonRecord }> {
    if (sources.length === 1 && targets.length === 1) {
      return [{ source: sources[0], target: targets[0] }];
    }

    const targetByKey = new Map<string, NormalizedComparisonRecord[]>();
    const unmatchedTargets = new Set(targets);

    for (const target of targets) {
      const key = this.normalizeKey(target.invoiceNumber);
      if (!key) {
        continue;
      }
      const list = targetByKey.get(key) ?? [];
      list.push(target);
      targetByKey.set(key, list);
    }

    const pairs: Array<{ source?: NormalizedComparisonRecord; target?: NormalizedComparisonRecord }> = [];
    for (const source of sources) {
      const key = this.normalizeKey(source.invoiceNumber);
      const candidates = key ? targetByKey.get(key) : undefined;
      const matchedTarget = candidates?.find((candidate) => unmatchedTargets.has(candidate));

      if (matchedTarget) {
        unmatchedTargets.delete(matchedTarget);
        pairs.push({ source, target: matchedTarget });
      } else {
        pairs.push({ source });
      }
    }

    for (const leftover of unmatchedTargets) {
      pairs.push({ target: leftover });
    }

    return pairs;
  }

  private comparePair(
    source: NormalizedComparisonRecord,
    target: NormalizedComparisonRecord,
  ): { checks: number; matched: number; discrepancies: CrossVerifyDiscrepancy[] } {
    const discrepancies: CrossVerifyDiscrepancy[] = [];
    let checks = 0;
    let matched = 0;
    const invoiceLabel = source.invoiceNumber ?? target.invoiceNumber ?? null;

    if (source.invoiceNumber || target.invoiceNumber) {
      checks += 1;
      if (this.normalizeKey(source.invoiceNumber) === this.normalizeKey(target.invoiceNumber)) {
        matched += 1;
      } else {
        discrepancies.push({
          invoiceNumber: invoiceLabel,
          field: 'invoiceNumber',
          sourceValue: source.invoiceNumber,
          targetValue: target.invoiceNumber,
          difference: null,
          status: 'MISMATCH',
          message: `Invoice number mismatch: '${source.invoiceNumber}' vs '${target.invoiceNumber}'.`,
        });
      }
    }

    const stringFields: Array<{ key: 'supplierName' | 'currency' | 'invoiceDate'; required: boolean }> = [
      { key: 'supplierName', required: true },
      { key: 'currency', required: false },
      { key: 'invoiceDate', required: false },
    ];

    for (const { key, required } of stringFields) {
      const srcVal = source[key];
      const tgtVal = target[key];
      if (!required && (srcVal === null || tgtVal === null)) {
        continue;
      }
      if (srcVal === null && tgtVal === null) {
        continue;
      }

      checks += 1;
      if (this.stringsMatch(srcVal, tgtVal)) {
        matched += 1;
      } else {
        discrepancies.push({
          invoiceNumber: invoiceLabel,
          field: key,
          sourceValue: srcVal,
          targetValue: tgtVal,
          difference: null,
          status: srcVal === null ? 'MISSING_IN_SOURCE' : tgtVal === null ? 'MISSING_IN_TARGET' : 'MISMATCH',
          message: `${key} mismatch: '${srcVal ?? 'missing'}' vs '${tgtVal ?? 'missing'}'.`,
        });
      }
    }

    const numericFields: Array<{ key: 'subtotal' | 'tax' | 'total'; required: boolean }> = [
      { key: 'subtotal', required: false },
      { key: 'tax', required: false },
      { key: 'total', required: true },
    ];

    for (const { key, required } of numericFields) {
      const srcVal = source[key];
      const tgtVal = target[key];
      if (!required && (srcVal === null || tgtVal === null)) {
        continue;
      }
      if (srcVal === null && tgtVal === null) {
        continue;
      }

      checks += 1;
      if (srcVal !== null && tgtVal !== null) {
        const diff = Number((srcVal - tgtVal).toFixed(2));
        if (Math.abs(diff) <= NUMERIC_TOLERANCE) {
          matched += 1;
        } else {
          discrepancies.push({
            invoiceNumber: invoiceLabel,
            field: key,
            sourceValue: srcVal,
            targetValue: tgtVal,
            difference: diff,
            status: 'MISMATCH',
            message: `${key} mismatch: ${srcVal.toFixed(2)} vs ${tgtVal.toFixed(2)} (diff ${diff.toFixed(2)}).`,
          });
        }
      } else {
        discrepancies.push({
          invoiceNumber: invoiceLabel,
          field: key,
          sourceValue: srcVal,
          targetValue: tgtVal,
          difference: null,
          status: srcVal === null ? 'MISSING_IN_SOURCE' : 'MISSING_IN_TARGET',
          message: `${key} is missing in ${srcVal === null ? 'source' : 'target'} document.`,
        });
      }
    }

    return { checks, matched, discrepancies };
  }

  private mapSpreadsheetRow(
    row: Record<string, unknown>,
    sourceLabel: string,
  ): NormalizedComparisonRecord | null {
    const invoiceNumber = this.cleanText(this.findAliasValue(row, INVOICE_NO_ALIASES));
    const supplierName = this.cleanText(this.findAliasValue(row, SUPPLIER_ALIASES));
    const customerName = this.cleanText(this.findAliasValue(row, CUSTOMER_ALIASES));
    const invoiceDate = this.cleanText(this.findAliasValue(row, DATE_ALIASES));
    const currency = this.cleanText(this.findAliasValue(row, CURRENCY_ALIASES));
    const subtotal = this.parseAmount(this.findAliasValue(row, SUBTOTAL_ALIASES));
    const tax = this.parseAmount(this.findAliasValue(row, TAX_ALIASES));
    const total = this.parseAmount(this.findAliasValue(row, TOTAL_ALIASES));

    if (!invoiceNumber && !supplierName && total === null && subtotal === null) {
      return null;
    }

    return {
      invoiceNumber,
      supplierName,
      customerName,
      invoiceDate: invoiceDate ? invoiceDate.slice(0, 10) : null,
      currency,
      subtotal,
      tax,
      total,
      sourceLabel,
    };
  }

  private findAliasValue(row: Record<string, unknown>, aliases: string[]): unknown {
    const normalizedEntries = Object.entries(row).map(([key, value]) => ({
      key: key.toLowerCase().replace(/[^a-z0-9]/g, ''),
      value,
    }));

    for (const alias of aliases) {
      const exact = normalizedEntries.find((entry) => entry.key === alias);
      if (exact && exact.value !== null && exact.value !== undefined) {
        return exact.value;
      }
    }

    for (const alias of aliases) {
      const partial = normalizedEntries.find((entry) => entry.key.includes(alias));
      if (partial && partial.value !== null && partial.value !== undefined) {
        return partial.value;
      }
    }

    return null;
  }

  private parseAmount(val: unknown): number | null {
    if (typeof val === 'number') {
      return Number.isFinite(val) ? val : null;
    }
    if (typeof val === 'string') {
      const cleaned = val.replace(/[^0-9.-]/g, '');
      if (!cleaned) {
        return null;
      }
      const num = Number(cleaned);
      return Number.isFinite(num) ? num : null;
    }
    return null;
  }

  private cleanText(val: unknown): string | null {
    if (val === null || val === undefined) {
      return null;
    }
    const str = String(val).trim();
    return str.length > 0 ? str : null;
  }

  private normalizeKey(val: string | null): string {
    return val ? val.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  }

  private stringsMatch(a: string | null, b: string | null): boolean {
    if (a === null || b === null) {
      return false;
    }
    return a.trim().toLowerCase() === b.trim().toLowerCase();
  }
}
