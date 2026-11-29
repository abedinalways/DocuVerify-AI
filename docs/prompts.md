# AI Prompts & Anti-Hallucination Design

## 1. System Instruction

Source: [`backend/src/ai/prompts/invoice-extraction.prompt.ts`](../backend/src/ai/prompts/invoice-extraction.prompt.ts)

```text
You are a strict financial document extraction engine.
Extract structured invoice, receipt, or financial ledger records ONLY from the provided text.
Rules:
1. NEVER invent, guess, extrapolate, or calculate missing values.
2. If any field is missing, illegible, or ambiguous, set that field to null and include the field name in uncertainFields with confidence <= 0.4.
3. Keep rawInvoiceDate verbatim as written in the document, and set invoiceDate to YYYY-MM-DD only when unambiguous.
4. Normalize currency to a 3-letter ISO code (e.g. USD, BDT, EUR, GBP) when clear, or preserve the printed symbol; otherwise null.
5. Preserve printed numeric amounts verbatim without altering totals even if arithmetic looks inconsistent.
6. If a document contains multiple distinct invoices, return one entry per invoice; if no invoice/receipt data exists, return an empty invoices array.
```

---

## 2. User Prompt Template & Chunking Strategy

- **Max Characters per Prompt Chunk:** `24,000` characters (`MAX_EXTRACTION_CHARS_PER_CHUNK`).
- **Page-Aware Chunking:** Multi-page PDFs are grouped along page boundaries (`--- Page N ---`) so invoice context stays intact and extracted records carry `sourcePageStart` / `sourcePageEnd` metadata.
- **Chunk Deduplication:** `GeminiLlmProvider` deduplicates records sharing normalized `invoiceNumber`, `total`, and page boundary across chunks.

```text
Filename: <original_filename>

Pages: <start>-<end> (or "Full document")

Document Content:
<chunk_text>
```

---

## 3. Structured JSON Output Schema

Source: [`backend/src/ai/prompts/invoice-extraction.schema.ts`](../backend/src/ai/prompts/invoice-extraction.schema.ts)

Gemini calls run with `temperature: 0`, `responseMimeType: "application/json"`, and `responseJsonSchema` enforcing nullable types (`['string', 'null']`, `['number', 'null']`) on every extractable field:

- `invoices[]`:
  - `invoiceNumber`, `invoiceDate`, `rawInvoiceDate`, `supplierName`, `customerName`, `currency`
  - `subtotal`, `tax`, `total`
  - `sourcePageStart`, `sourcePageEnd`
  - `lineItems[]`: `{ description, quantity, unitPrice, amount, uncertain }`
  - `confidenceMap`: per-field scores (`0.0` to `1.0`)
  - `uncertainFields[]`: field names flagged by the model

---

## 4. Model Resilience & Embedding Configuration

- **Primary Extraction Model:** `gemini-3.5-flash-lite` (`GEMINI_EXTRACTION_MODEL`)
- **Automatic Fallback Chain:** `gemini-3.1-flash-lite`, `gemini-3.8-flash`, `gemini-3.5-flash` (`GEMINI_FALLBACK_MODELS`) on transient `404`, `429`, `500`, `503`, `504`, or `AbortError` timeouts (`25s` per request).
- **Embedding Model:** `gemini-embedding-001` configured with `outputDimensionality: 768` stored in PostgreSQL `vector(768)` with an HNSW cosine index.

---

## 5. Deterministic Grounding Sanitizer

Source: [`backend/src/ai/sanitizers/invoice-grounding.sanitizer.ts`](../backend/src/ai/sanitizers/invoice-grounding.sanitizer.ts)

After the LLM returns JSON, `InvoiceGroundingSanitizer` runs deterministically:
1. Converts placeholder strings (`"N/A"`, `"Unknown"`, `"null"`, `"-"`, etc.) into `null`.
2. Strictly validates `YYYY-MM-DD` calendar dates (rejecting invalid dates such as `2026-02-31` while preserving `rawInvoiceDate`).
3. Verifies alphanumeric/token/numeric grounding of `invoiceNumber`, `supplierName`, `customerName`, `subtotal`, `tax`, and `total` against the extracted source `rawText`—automatically adding ungrounded values to `uncertainFields` and capping their confidence (`<= 0.35` / `0.40`).
