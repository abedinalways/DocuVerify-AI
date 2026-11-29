import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_DIR = path.join(__dirname, 'dataset');
const GROUND_TRUTH_PATH = path.join(__dirname, 'ground_truth.json');
const RESULTS_PATH = path.join(__dirname, 'results.json');
const API_BASE = (process.env.EVAL_API_URL || 'http://localhost:4000/api').replace(/\/+$/, '');

function normalizeString(val) {
  if (val === null || val === undefined) {
    return null;
  }
  return String(val).trim().toLowerCase().replace(/\s+/g, ' ');
}

function compareField(field, expected, actual) {
  if (expected === null) {
    return actual === null || actual === undefined;
  }
  if (typeof expected === 'number') {
    return actual !== null && actual !== undefined && Math.abs(Number(actual) - expected) <= 0.02;
  }
  return normalizeString(expected) === normalizeString(actual);
}

async function uploadSingleFile(filePath, filename) {
  const buffer = await fs.readFile(filePath);
  const formData = new FormData();
  formData.append('files', new Blob([new Uint8Array(buffer)]), filename);

  const response = await fetch(`${API_BASE}/documents/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Upload failed for ${filename} with HTTP ${response.status}`);
  }
  const body = await response.json();
  return body.documents[0];
}

async function waitForTerminalStatus(documentId, timeoutMs = 120_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const res = await fetch(`${API_BASE}/documents/${documentId}`);
    if (!res.ok) {
      throw new Error(`Failed polling document ${documentId}`);
    }
    const doc = await res.json();
    if (doc.status !== 'PENDING' && doc.status !== 'PROCESSING') {
      return doc;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Timed out waiting for document ${documentId}`);
}

async function runCrossVerify(sourceId, targetId) {
  const res = await fetch(`${API_BASE}/cross-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sourceDocumentId: sourceId, targetDocumentId: targetId }),
  });
  if (!res.ok) {
    throw new Error(`Cross-verify failed with HTTP ${res.status}`);
  }
  return res.json();
}

async function main() {
  const truth = JSON.parse(await fs.readFile(GROUND_TRUTH_PATH, 'utf-8'));
  const docsByFilename = new Map();
  const documentReports = [];

  let totalFieldsEvaluated = 0;
  let totalFieldsMatched = 0;
  let validDocsTotal = 0;
  let validDocsSucceeded = 0;
  let failureDocsTotal = 0;
  let failureDocsRejectedOrFailed = 0;
  let validationRulesTotal = 0;
  let validationRulesMatched = 0;

  for (const item of truth.documents) {
    const filePath = path.join(DATASET_DIR, item.filename);
    const wallStart = Date.now();
    const uploaded = await uploadSingleFile(filePath, item.filename);
    const finalDoc = await waitForTerminalStatus(uploaded.id);
    const wallElapsedMs = Date.now() - wallStart;

    docsByFilename.set(item.filename, finalDoc);

    const isExpectedFailure = item.expectedOutcome === 'FAILED';
    if (isExpectedFailure) {
      failureDocsTotal += 1;
      if (finalDoc.status === 'FAILED') {
        failureDocsRejectedOrFailed += 1;
      }
    } else {
      validDocsTotal += 1;
      if (finalDoc.status === 'COMPLETED' || finalDoc.status === 'NEEDS_REVIEW') {
        validDocsSucceeded += 1;
      }
    }

    const fieldChecks = {};
    let docFieldTotal = 0;
    let docFieldMatched = 0;

    if (item.expectedFields) {
      const invoice = finalDoc.extractedInvoices?.[0] ?? {};
      for (const [field, expectedVal] of Object.entries(item.expectedFields)) {
        const actualVal = invoice[field] ?? null;
        const matched = compareField(field, expectedVal, actualVal);
        docFieldTotal += 1;
        totalFieldsEvaluated += 1;
        if (matched) {
          docFieldMatched += 1;
          totalFieldsMatched += 1;
        }
        fieldChecks[field] = { expected: expectedVal, actual: actualVal, matched };
      }
    }

    const actualRules = new Set((finalDoc.validationIssues ?? []).map((i) => i.ruleCode));
    let ruleMatched = true;
    for (const expectedRule of item.expectedIssueRules) {
      validationRulesTotal += 1;
      if (actualRules.has(expectedRule)) {
        validationRulesMatched += 1;
      } else {
        ruleMatched = false;
      }
    }

    documentReports.push({
      filename: item.filename,
      documentId: finalDoc.id,
      documentType: finalDoc.documentType,
      pageCount: finalDoc.pageCount,
      expectedOutcome: item.expectedOutcome,
      actualOutcome: finalDoc.status,
      outcomeMatched: finalDoc.status === item.expectedOutcome,
      processingTimeMs: finalDoc.processingTimeMs ?? wallElapsedMs,
      wallElapsedMs,
      ocrConfidence: finalDoc.ocrConfidence,
      fieldAccuracy:
        docFieldTotal > 0 ? Number(((docFieldMatched / docFieldTotal) * 100).toFixed(2)) : null,
      fieldChecks,
      expectedIssueRules: item.expectedIssueRules,
      actualIssueRules: Array.from(actualRules),
      ruleMatched,
    });
  }

  const crossVerifyReports = [];
  for (const cv of truth.crossVerifications) {
    const sourceDoc = docsByFilename.get(cv.source);
    const targetDoc = docsByFilename.get(cv.target);
    const actual = await runCrossVerify(sourceDoc.id, targetDoc.id);
    crossVerifyReports.push({
      source: cv.source,
      target: cv.target,
      expectedType: cv.expectedType,
      actualType: actual.verificationType,
      expectedStatus: cv.expectedStatus,
      actualStatus: actual.status,
      matchScore: actual.matchScore,
      passed:
        actual.verificationType === cv.expectedType &&
        actual.status === cv.expectedStatus,
    });
  }

  const validTimings = documentReports
    .filter((d) => d.expectedOutcome !== 'FAILED' && typeof d.processingTimeMs === 'number')
    .map((d) => d.processingTimeMs);

  const summary = {
    measuredAt: new Date().toISOString(),
    totalDatasetDocuments: truth.documents.length,
    validDocuments: validDocsTotal,
    corruptedFailureTestDocuments: failureDocsTotal,
    documentSuccessRatePct: Number(((validDocsSucceeded / validDocsTotal) * 100).toFixed(2)),
    validDocumentFailureRatePct: Number(
      (((validDocsTotal - validDocsSucceeded) / validDocsTotal) * 100).toFixed(2),
    ),
    corruptedFileDetectionRatePct: Number(
      ((failureDocsRejectedOrFailed / failureDocsTotal) * 100).toFixed(2),
    ),
    overallExtractionAccuracyPct: Number(
      ((totalFieldsMatched / totalFieldsEvaluated) * 100).toFixed(2),
    ),
    fieldsMatched: totalFieldsMatched,
    fieldsEvaluated: totalFieldsEvaluated,
    validationRuleDetectionPct:
      validationRulesTotal > 0
        ? Number(((validationRulesMatched / validationRulesTotal) * 100).toFixed(2))
        : 100,
    crossVerificationPassRatePct: Number(
      (
        (crossVerifyReports.filter((r) => r.passed).length / crossVerifyReports.length) *
        100
      ).toFixed(2),
    ),
    avgProcessingTimeMs: Math.round(
      validTimings.reduce((a, b) => a + b, 0) / validTimings.length,
    ),
    minProcessingTimeMs: Math.min(...validTimings),
    maxProcessingTimeMs: Math.max(...validTimings),
  };

  const payload = {
    summary,
    documents: documentReports,
    crossVerifications: crossVerifyReports,
  };

  await fs.writeFile(RESULTS_PATH, JSON.stringify(payload, null, 2), 'utf-8');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
