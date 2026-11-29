# DocuVerify AI

DocuVerify AI is a full-stack document intelligence platform for automated ingestion, OCR, structured financial extraction, deterministic validation, cross-document verification, and hybrid full-text + semantic search across PDFs, scanned images, and spreadsheets.

---

## Documentation Index

| Document | Description |
| --- | --- |
| [`docs/architecture.md`](docs/architecture.md) | High-level architecture flowchart, 25-page chunked PDF processing flow, PostgreSQL + `pgvector` ER schema, and engineering trade-offs |
| [`docs/prompts.md`](docs/prompts.md) | Gemini financial extraction system prompt, chunking strategy, nullable JSON schema, fallback chain, and deterministic grounding sanitizer |
| [`docs/evaluation-report.md`](docs/evaluation-report.md) | Live benchmark report on the 12-document evaluation dataset ([`evaluation/results.json`](evaluation/results.json)) and test suite coverage |
| [`docs/ai-disclosure.md`](docs/ai-disclosure.md) | Transparent disclosure of AI-assisted development and human verification gates |

---

## Core Capabilities

- **Multi-Format Processing (`doc-processor`):** Extracts digital text (`PyMuPDF`), preprocesses and OCRs skewed or noisy scans (`OpenCV` Otsu deskewing + `Tesseract`, including multi-frame `.tiff`), and parses `.xlsx`, `.xls`, and `.csv` sheets with shifted header detection (`pandas` / `openpyxl` / `xlrd`). Supported formats: `.pdf`, `.png`, `.jpg`, `.jpeg`, `.tiff`, `.tif`, `.xlsx`, `.xls`, `.csv` (up to `200 MB` per file, `20` files per upload request).
- **Resilient Asynchronous Pipeline:** Streams uploads directly to disk with SHA-256 hashing and schedules jobs in `Redis` + `BullMQ`. Multi-page PDFs are processed in `25`-page batches with incremental progress tracking, keeping memory overhead bounded on large documents.
- **Anti-Hallucination Extraction & Embeddings:** Runs Google Gemini structured JSON extraction (`gemini-3.5-flash-lite` with fallback models and `temperature: 0`), validates outputs through `InvoiceGroundingSanitizer`, and indexes `768`-dimension vectors (`gemini-embedding-001`) into `PostgreSQL` (`pgvector` HNSW).
- **Validation & Human-in-the-Loop Audit:** Flags `MISSING_REQUIRED_FIELD`, `TOTAL_MATH_MISMATCH`, `DUPLICATE_INVOICE_NUMBER`, and `LOW_CONFIDENCE_FIELD`. Supports inline invoice edits with immutable `invoice_corrections` audit records and issue resolution tracking.
- **Cross-Document Verification:** Reconciles pairs of documents (`PDF_TO_PDF` and `PDF_TO_EXCEL`) across key financial attributes (`invoiceNumber`, `invoiceDate`, `supplierName`, `customerName`, `subtotal`, `tax`, `total`) with discrepancy breakdowns and match scoring.
- **Hybrid Search (`GET /api/search`):** Combines PostgreSQL `to_tsvector` GIN full-text ranking, `pgvector` cosine distance, Reciprocal Rank Fusion (RRF), and structured metadata filters.

---

## Repository Structure

```text
docuverify-ai/
├── doc-processor/      # Python FastAPI service (PyMuPDF, OpenCV, Tesseract, pandas)
├── backend/            # NestJS 11 REST API, Prisma ORM, BullMQ worker, AI & Validation engines
├── frontend/           # Next.js 15 App Router UI (SSR Server Components + Tailwind CSS v4)
├── evaluation/         # Synthetic 12-doc dataset generator, ground truth, and live runner
├── docs/               # Architecture, prompts, live evaluation report, and AI disclosure
├── docker-compose.yml  # PostgreSQL 16 (pgvector), Redis 7, and doc-processor container
└── .env.example        # Environment template
```

---

## Quick Start

### Prerequisites

- **Docker & Docker Compose** (runs PostgreSQL 16 with `pgvector`, Redis 7, and `doc-processor` on Linux with `Tesseract` + `OpenCV`)
- **Node.js `v20+`** and `npm`
- **Google Gemini API Key** (`GEMINI_API_KEY`)

### 1. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and set your `GEMINI_API_KEY` (default database, Redis, ports, and Gemini model chain are preconfigured in `.env.example`).

### 2. Start Infrastructure & Document Processor

```bash
docker compose up -d --build
```

Confirm all three containers are healthy (`postgres` on `:5432`, `redis` on `:6379`, `doc-processor` on `:8000`):

```bash
docker compose ps
curl http://localhost:8000/health
```

### 3. Start Backend API & Worker

```bash
cd backend
npm install
npm run prisma:generate
npm run prisma:deploy
npm run start:dev
```

Verify the API is listening on `http://localhost:4000/api`:

```bash
curl http://localhost:4000/api/health
```

### 4. Start Frontend Dashboard

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## REST API Reference (`http://localhost:4000/api`)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service, PostgreSQL, Redis, and `doc-processor` readiness check |
| `POST` | `/api/documents/upload` | Multipart upload (`files` or `file`, max `20` files) and queue dispatch |
| `GET` | `/api/documents` | Paginated document list with status and document-type filters |
| `GET` | `/api/documents/:id` | Document metadata, processing logs, validation issues, and invoice summary |
| `GET` | `/api/documents/:id/content` | Extracted text, per-page OCR metadata, and parsed spreadsheet tables |
| `GET` | `/api/documents/:id/invoices` | Structured invoices extracted for the document |
| `POST` | `/api/documents/:id/reprocess` | Re-queue document for extraction and validation |
| `GET` | `/api/documents/:id/validation` | Validation summary, open/resolved issues, and audit history |
| `POST` | `/api/documents/:id/validate` | Re-run deterministic validation rules on demand |
| `PATCH` | `/api/documents/:id/invoices/:invoiceId` | Apply manual invoice correction and write audit entries |
| `PATCH` | `/api/validation-issues/:issueId` | Mark a validation issue resolved or dismissed |
| `POST` | `/api/cross-verify` | Compare source and target documents (`PDF_TO_PDF` / `PDF_TO_EXCEL`) |
| `GET` | `/api/cross-verify` | List stored cross-verification reports |
| `GET` | `/api/cross-verify/:id` | Inspect full discrepancy details for a verification run |
| `GET` | `/api/search` | Hybrid (`hybrid` / `keyword` / `semantic`) search with metadata filters |
| `GET` | `/api/search/stats` | Corpus summary counts for dashboard KPIs |

Internal `doc-processor` (`http://localhost:8000`) endpoints: `GET /health`, `POST /process`, `POST /process-batch`.

---

## Automated Tests & Live Evaluation

### Run All Automated Test Suites

```bash
# 1. Python doc-processor tests (using virtualenv)
cd doc-processor && PYTHONPATH=. ./.venv/bin/pytest -v tests/test_processor.py

# 2. NestJS backend unit tests, API e2e tests, and production build
cd backend && npm test && npm run test:e2e && npm run build

# 3. Next.js frontend typecheck, unit tests, and production build
cd frontend && npm run typecheck && npm test && npm run build
```

### Run Labeled Evaluation Benchmark

With Docker services (`docker compose up -d`) and the backend running on port `4000`:

```bash
# Optional: regenerate synthetic dataset + ground truth
python3 evaluation/generate_dataset.py

# Execute live end-to-end benchmark and update evaluation/results.json
node evaluation/run_evaluation.mjs
```

### Latest Measured Benchmark Results (`evaluation/results.json`)

| Metric | Result | Notes |
| --- | --- | --- |
| Valid Document Success Rate | **100.00%** (`10 / 10`) | Zero unexpected pipeline failures |
| Corrupted File Detection | **100.00%** (`2 / 2`) | Gracefully rejected in `7 ms` – `13 ms` |
| Field-Level Extraction Accuracy | **100.00%** (`61 / 61` fields) | Verified across PDF, PNG, JPEG, TIFF, and 50-page hybrid PDF |
| Validation Rule Detection | **100.00%** | Missing fields, math mismatch, duplicates, low confidence |
| Cross-Verification Accuracy | **100.00%** (`3 / 3` pairs) | `PDF_TO_PDF` (`1.0000`) & `PDF_TO_EXCEL` (`0.8571`, `1.0000`) |
| Average Pipeline Latency | **2,457 ms** | 50-page hybrid PDF completed in `2,635 ms` |
