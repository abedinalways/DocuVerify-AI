# System Architecture & Database Schema

## 1. High-Level Architecture

DocuVerify AI separates lightweight API orchestration from CPU-heavy document parsing and long-running background AI/OCR jobs:

```mermaid
flowchart TD
    User["User Browser (Next.js 15 App Router)"]
    NextSSR["Next.js Server & Client (:3000)"]
    NestAPI["NestJS REST API (:4000)"]
    BullQueue["Redis + BullMQ Queue (:6379)"]
    Worker["BullMQ Worker (Chunked PDF & Pipeline)"]
    PyService["Python FastAPI doc-processor (:8000)\nPyMuPDF + OpenCV + Tesseract + Pandas"]
    GeminiAPI["Google Gemini API\nExtraction (3.5 Flash Lite + Fallback)\nEmbeddings (gemini-embedding-001)"]
    Postgres["PostgreSQL 16 + pgvector (:5432)\nStructured Tables + HNSW + GIN Indexes"]
    Disk["Disk Upload Storage (Streamed SHA-256)"]

    User --> NextSSR
    NextSSR -->|SSR + Client Fetch| NestAPI
    NestAPI -->|Stream Upload| Disk
    NestAPI -->|Enqueue Job| BullQueue
    NestAPI -->|Query / Search / Cross-Verify| Postgres
    BullQueue --> Worker
    Worker -->|Read File| Disk
    Worker -->|25-Page Chunked HTTP Calls| PyService
    Worker -->|Structured JSON + 768-dim Vector| GeminiAPI
    Worker -->|Persist Results & Validation| Postgres
```

---

## 2. Large PDF & Background Processing Flow (Up to ~1000 Pages)

```mermaid
sequenceDiagram
    participant U as Frontend / Client
    participant A as NestJS Upload API
    participant R as Redis / BullMQ
    participant P as Python doc-processor
    participant G as Gemini AI + Sanitizer
    participant V as Validation Engine
    participant D as PostgreSQL + pgvector

    U->>A: POST /api/documents/upload (multipart stream)
    A->>D: Save PENDING document + UPLOAD log
    A->>R: Enqueue job (documentId)
    A-->>U: 201 Created (Immediate response)

    R->>A: Worker picks up job
    loop PDF chunks (25 pages per batch)
        A->>P: POST /process?start_page=N&end_page=M
        P-->>A: Digital text / OpenCV+Tesseract OCR per page
        A->>D: Update progressPercent & processedPages
    end

    A->>D: Upsert document_contents (raw_text, pages_json, sheets_json)
    A->>G: Chunked prompt extraction + GroundingSanitizer
    G-->>A: Extracted invoices + 768-dim vector
    A->>D: Save extracted_invoices + pgvector embedding
    A->>V: Run RequiredFields, NumericConsistency & Duplicate rules
    V->>D: Save validation_issues & set COMPLETED / NEEDS_REVIEW
```

---

## 3. Database Schema (PostgreSQL 16 + pgvector)

```mermaid
erDiagram
    documents ||--o| document_contents : "has raw text & embedding"
    documents ||--o{ extracted_invoices : "contains 0..N invoices"
    documents ||--o{ validation_issues : "flagged with"
    documents ||--o{ processing_logs : "audited by"
    documents ||--o{ cross_verifications : "sourceDocument"
    documents ||--o{ cross_verifications : "targetDocument"
    extracted_invoices ||--o{ invoice_corrections : "edited via"
    extracted_invoices ||--o{ validation_issues : "triggers"

    documents {
        uuid id PK
        string original_filename
        string storage_path
        string mime_type
        string file_extension
        enum document_type
        bigint file_size_bytes
        string sha256_hash
        enum status
        int progress_percent
        int page_count
        int processed_pages
        enum extraction_method
        float ocr_confidence
        int processing_time_ms
        string last_error
        jsonb warnings
        timestamp created_at
        timestamp processed_at
    }

    document_contents {
        uuid id PK
        uuid document_id FK
        text raw_text
        jsonb pages_json
        jsonb sheets_json
        vector_768 embedding
    }

    extracted_invoices {
        uuid id PK
        uuid document_id FK
        string invoice_number
        date invoice_date
        string raw_invoice_date
        string supplier_name
        string customer_name
        string currency
        decimal subtotal
        decimal tax
        decimal total
        jsonb line_items
        jsonb confidence_map
        boolean is_manually_corrected
        string corrected_by
        int source_page_start
        int source_page_end
    }

    invoice_corrections {
        uuid id PK
        uuid extracted_invoice_id FK
        string field_name
        jsonb previous_value
        jsonb new_value
        string corrected_by
        string reason
        timestamp created_at
    }

    validation_issues {
        uuid id PK
        uuid document_id FK
        uuid extracted_invoice_id FK
        string rule_code
        string field_name
        enum severity
        enum status
        string expected_value
        string actual_value
        string message
        timestamp resolved_at
    }

    cross_verifications {
        uuid id PK
        uuid source_document_id FK
        uuid target_document_id FK
        enum verification_type
        enum status
        float match_score
        string summary
        jsonb discrepancies
        timestamp created_at
    }

    processing_logs {
        uuid id PK
        uuid document_id FK
        enum stage
        enum status
        int attempt
        int duration_ms
        string message
        jsonb metadata
        timestamp created_at
    }
```

---

## 4. Key Architecture Decisions

1. **Separated Python Processing Microservice (`doc-processor`):** Keeps native PDF (`PyMuPDF`), image preprocessing (`OpenCV`), OCR (`Tesseract`), and spreadsheet (`pandas` / `openpyxl` / `xlrd`) dependencies isolated from the NestJS API process.
2. **25-Page Chunked PDF Processing + Disk Streaming:** Uploaded files stream straight to disk rather than buffering in Redis or RAM, and large PDFs run in 25-page batches so a 1000-page PDF reports live progress (`progress_percent`) without HTTP timeouts.
3. **Normalized `document_contents` Separation:** Large `raw_text`, `pages_json`, and `vector(768)` columns sit in `document_contents` rather than `documents`, keeping document queue and listing queries fast.
4. **PostgreSQL `pgvector` + GIN Full-Text Indexes:** Storing relational invoice columns (`Decimal(14,2)`), `to_tsvector` GIN index, and `pgvector` HNSW index in one PostgreSQL instance enables atomic Hybrid RRF search (`keyword` + `semantic` + structured metadata filters) without external vector DB sync drift.
5. **Deterministic Grounding & Validation Layer:** LLMs never decide financial correctness alone. Every extraction passes through `InvoiceGroundingSanitizer` and deterministic math/duplicate rules (`NumericConsistencyRule`, `RequiredFieldsRule`, `DuplicateDetectionRule`).
6. **Provider & Pipeline Extensibility:** LLM extraction (`LLM_EXTRACTOR_PROVIDER`), embeddings (`EMBEDDING_PROVIDER`), post-processing hooks (`DOCUMENT_POST_PROCESSORS`), and validation rules (`ValidationRule[]`) sit behind clean interfaces so adding new providers or rules does not alter core orchestration.
