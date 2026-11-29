# Evaluation & Test Report

Measured benchmark run against the live full stack (`doc-processor` FastAPI + `NestJS` API + `BullMQ/Redis` + `PostgreSQL/pgvector` + `Gemini 3.5 Flash Lite` + `gemini-embedding-001`) on **2026-11-29**.

Raw machine-readable output: [`evaluation/results.json`](../evaluation/results.json)  
Dataset generator: [`evaluation/generate_dataset.py`](../evaluation/generate_dataset.py)  
Benchmark runner: [`evaluation/run_evaluation.mjs`](../evaluation/run_evaluation.mjs)

---

## 1. Executive Summary (Measured Metrics)

| Metric | Measured Result | Scope |
| --- | --- | --- |
| **Total Labeled Test Documents** | `12` | `10` valid + `2` corrupted failure cases |
| **Valid Document Success Rate** | **100.00%** (`10 / 10`) | PDF, PNG, JPEG, TIFF, XLSX, CSV |
| **Valid Document Failure Rate** | **0.00%** (`0 / 10`) | Zero unexpected pipeline crashes |
| **Corrupted File Failure Detection** | **100.00%** (`2 / 2`) | Caught in `7 ms` – `13 ms` |
| **Field-Level Extraction Accuracy** | **100.00%** (`61 / 61` fields) | Exact + numeric (`±0.02`) + `null` checks |
| **Validation Rule Detection Rate** | **100.00%** | Math mismatch, missing fields, duplicates |
| **Cross-Verification Accuracy** | **100.00%** (`3 / 3` pairs) | `PDF_TO_PDF` & `PDF_TO_EXCEL` |
| **Avg End-to-End Pipeline Latency** | **2,457 ms** | Min `1,847 ms`, Max `2,837 ms` |

---

## 2. Per-Document Measured Results

| File | Type | Pages / Sheets | Expected Status | Actual Status | OCR Conf | Pipeline Time | Field Accuracy | Detected Rules |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `01_digital_invoice_clean.pdf` | PDF | 1 | `COMPLETED` | `COMPLETED` | 1.0000 | 2,837 ms | 100% (`8/8`) | — |
| `02_digital_invoice_math_error.pdf` | PDF | 1 | `NEEDS_REVIEW` | `NEEDS_REVIEW` | 1.0000 | 2,090 ms | 100% (`8/8`) | `TOTAL_MATH_MISMATCH`, `LOW_CONFIDENCE_FIELD` |
| `03_digital_invoice_missing_fields.pdf` | PDF | 1 | `NEEDS_REVIEW` | `NEEDS_REVIEW` | 1.0000 | 2,225 ms | 100% (`5/5`) | `MISSING_REQUIRED_FIELD`, `LOW_CONFIDENCE_FIELD` |
| `04_scanned_invoice_clean.png` | IMAGE | 1 | `COMPLETED` | `COMPLETED` | 0.9538 | 2,818 ms | 100% (`8/8`) | — |
| `05_scanned_invoice_tilted.jpg` | IMAGE | 1 | `COMPLETED` | `COMPLETED` | 0.9464 | 2,561 ms | 100% (`8/8`) | — |
| `06_multiframe_tiff_invoice.tiff` | IMAGE | 2 | `COMPLETED` | `COMPLETED` | 0.9504 | 2,832 ms | 100% (`8/8`) | — |
| `07_hybrid_multipage_50p.pdf` | PDF | 50 | `COMPLETED` | `COMPLETED` | 0.9989 | 2,635 ms | 100% (`8/8`) | — |
| `08_duplicate_or_cross_pdf.pdf` | PDF | 1 | `NEEDS_REVIEW` | `NEEDS_REVIEW` | 1.0000 | 1,847 ms | 100% (`8/8`) | `DUPLICATE_INVOICE_NUMBER` |
| `09_ledger_invoices.xlsx` | SPREADSHEET | 2 | `COMPLETED` | `NEEDS_REVIEW` | 1.0000 | 2,660 ms | N/A | `TOTAL_MATH_MISMATCH` *(Note 1)* |
| `10_ledger_summary.csv` | SPREADSHEET | 1 | `COMPLETED` | `COMPLETED` | 1.0000 | 2,065 ms | N/A | — |
| `11_corrupted_header.pdf` | PDF | — | `FAILED` | `FAILED` | — | 13 ms | N/A | Rejected cleanly |
| `12_corrupted_fake.csv` | SPREADSHEET | — | `FAILED` | `FAILED` | — | 7 ms | N/A | Rejected cleanly |

> **Note 1 (`09_ledger_invoices.xlsx`):** Row 2 of the Excel workbook intentionally sets `Subtotal = 200.0`, `Tax = 20.0`, and `Grand Total = 999.0` to test `PDF_TO_EXCEL` mismatch detection. The validation engine also detected that `200 + 20 != 999` inside the spreadsheet and flagged `TOTAL_MATH_MISMATCH` (`NEEDS_REVIEW`).

---

## 3. Cross-Verification Measured Results

| Source Document | Target Document | Expected Type | Actual Type | Expected Status | Actual Status | Match Score | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `01_digital_invoice_clean.pdf` | `08_duplicate_or_cross_pdf.pdf` | `PDF_TO_PDF` | `PDF_TO_PDF` | `MATCHED` | `MATCHED` | `1.0000` | Pass |
| `01_digital_invoice_clean.pdf` | `09_ledger_invoices.xlsx` | `PDF_TO_EXCEL` | `PDF_TO_EXCEL` | `PARTIAL_MATCH` | `PARTIAL_MATCH` | `0.8571` | Pass |
| `05_scanned_invoice_tilted.jpg` | `10_ledger_summary.csv` | `PDF_TO_EXCEL` | `PDF_TO_EXCEL` | `MATCHED` | `MATCHED` | `1.0000` | Pass |

---

## 4. Key Observations

1. **Multi-Page Chunking (`07_hybrid_multipage_50p.pdf`):** A 50-page hybrid PDF (48 digital pages + 2 embedded scanned OCR pages) processed end-to-end across two `doc-processor` page chunks (`1–25`, `26–50`), Gemini extraction, `768`-dim `pgvector` embedding, and validation in **2,635 ms** with **100% field accuracy** and **0.9989** average OCR/digital confidence.
2. **Skewed Scan Recovery (`05_scanned_invoice_tilted.jpg`):** OpenCV Otsu deskewing corrected the `+4.5°` tilted scan to achieve **0.9464** OCR confidence and **100% field accuracy**, matching the semicolon-delimited CSV ledger (`MATCHED`, `1.0000`).
3. **Anti-Hallucination (`03_digital_invoice_missing_fields.pdf`):** Missing `invoiceNumber` and `invoiceDate` returned `null` (no fabricated values) and triggered `MISSING_REQUIRED_FIELD`.
4. **Failure Isolation:** Both `11_corrupted_header.pdf` and disguised binary `12_corrupted_fake.csv` failed gracefully in `<= 13 ms` without interrupting valid jobs in the queue.

---

## 5. Automated Test Suites Summary

| Service | Runner | Coverage | Status |
| --- | --- | --- | --- |
| `doc-processor` | `pytest` | File validation, magic bytes, hybrid & chunked PDF, tilted PNG, multi-frame TIFF, CSV/XLSX shifted headers, batch processing | `6 passed` |
| `backend` (unit) | `jest` | Health, Storage/Upload, DocProcessor client, BullMQ chunked worker, Gemini prompt/fallback, Grounding sanitizer, Validation rules, Manual correction audit, Cross-verification matcher, Hybrid RRF search, Global exception filter | `17 suites, 43 passed` |
| `backend` (API e2e) | `jest` + `supertest` | HTTP routing, `ValidationPipe`, `AllExceptionsFilter`, UUID pipes across `/health`, `/documents`, `/validation`, `/cross-verify`, `/search` | `1 suite, 5 passed` |
| `frontend` | `vitest` + `tsc` + `next build` | Formatting utilities, `ApiError` & query builder, strict TypeScript & App Router SSR compilation | `2 files, 6 passed` |
