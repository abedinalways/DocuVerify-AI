# Disclosure of AI-Assisted Development

In accordance with the assessment deliverables, this document transparently outlines how AI coding assistants and LLM tools were used while building **DocuVerify AI**, along with the engineering verification steps applied throughout development.

## 1. Scope of AI Assistance

- **AI Coding Assistant:** Used incrementally across architecture planning, TypeScript/Python module scaffolding, refactoring, test case drafting, and documentation formatting.
- **Runtime AI Services:** Google Gemini API (`@google/genai`) powers structured invoice extraction (`gemini-3.5-flash-lite` with fallback) and semantic embeddings (`gemini-embedding-001`).

## 2. Human Verification & Engineering Controls

Every AI-generated component was reviewed, tested, and verified iteratively in small branch-based milestones:

1. **Incremental Branch & Build Gates:** Work was split across feature branches (`chore/docker-infra`, `feat/doc-processor`, `feat/backend-core`, `feat/ai-extraction`, `feat/validation-cross-verify`, `feat/search-api`, `feat/frontend`, `feat/evaluation-docs`) with type-checking, linting, unit tests, and live integration tests run before each commit.
2. **Real-World Bugs Identified & Fixed During Verification:**
   - **OpenCV Deskew Sign Inversion (`image_ocr.py`):** Live container tests caught opposite rotation signs in `cv2.minAreaRect` on OpenCV 5.1, plus redundant double Tesseract invocations (`image_to_data` + `image_to_string`) and slow `fastNlMeansDenoising`.
   - **Spreadsheet Header Shifting (`spreadsheet_processor.py`):** Early testing caught multi-row invoice banners causing `Unnamed: 0` columns and CSV numeric string coercion issues; replaced with 15-row header scoring and leading-zero ID preservation.
   - **Live Gemini Model Availability & Fallback (`gemini-llm.provider.ts`):** Live API checks identified retired `gemini-2.5-flash` endpoints and occasional `503` high-demand spikes, leading to `gemini-3.5-flash-lite` primary selection plus automatic model fallback and timeout protection.
   - **Cross-Document Duplicate False Positives (`validation.repository.ts`):** Live E2E testing with PDF invoices and Excel ledgers caught `DuplicateDetectionRule` falsely flagging invoice numbers listed inside reference spreadsheets; scoped duplicate checks to non-spreadsheet documents.
   - **Next.js App Router Rendering & Dev Cache Hygiene:** Refactored `page.tsx`, `/documents/[id]`, `/search`, `/cross-verify`, and `AppShell` to Server Components with isolated `NEXT_DIST_DIR` build support and global error boundaries (`error.tsx`, `global-error.tsx`, `not-found.tsx`).
3. **Measured Evaluation:** All metrics reported in [`docs/evaluation-report.md`](evaluation-report.md) were measured directly against the running system using [`evaluation/run_evaluation.mjs`](../evaluation/run_evaluation.mjs) rather than estimated.
