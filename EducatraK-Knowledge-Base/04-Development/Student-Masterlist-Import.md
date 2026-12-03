# Student masterlist import (Live API)

The current approved contract is in [the Live student masterlist import decision](../06-Decisions/2026-12-03-live-student-masterlist-import.md). This page records the implementation and its current validation boundary.

## Frontend workflow

`frontend/src/features/students/StudentImportPage.tsx` keeps the pre-existing MockDB file-selection prototype and selects a separate Live API workflow only when the Live API is enabled. The Live workflow reads CSV or XLSX in the browser, supports manual field mapping and worksheet selection, requests a read-only server preview, shows row-level validation and missing Enrolled students, and requires a confirmation dialog before apply. Failed Live API requests remain errors; no MockDB write or fallback is performed.

Supported mapped fields are LRN, full name or separate first/middle/last names, grade, and section. Guardian, personal, and financial columns are not imported. Existing names are displayed for comparison and never updated by this import. File size is limited to 10 MiB; each worksheet is limited to 5,000 data rows. Multiple non-empty XLSX worksheets require an explicit choice. LRNs should be text cells; no digits are padded or inferred from numeric cells.

## Backend contract

Both endpoints are authenticated and require the Registrar's `students.manage` capability:

- `POST /api/students/import/preview`: `{ "rows": [{ "source_row", "lrn", "full_name", "grade_level", "section" }] }`. Returns `data.summary`, `data.rowResults`, `data.missingStudents`, an encrypted `data.previewToken`, and token lifetime. It performs no writes.
- `POST /api/students/import/apply`: same rows plus `previewToken`, UUID `idempotencyKey`, `inactiveStudentIds`, and optional `sourceFileName`. Returns persisted counts and batch UUID in `data`.

The service matches by exact 12-digit LRN. Duplicate uploaded LRNs are blocked. Grade and section must resolve to one active grade and one active, non-archived section belonging to it. Valid rows are eligible even when other rows are blocked. A valid LRN on a blocked row still counts as present for missing-student detection.

New rows create Enrolled students. Existing matching students only receive grade/section updates; their name and LRN are preserved. Matching Inactive students become Enrolled. Only explicitly selected missing Enrolled students become Inactive. Invalid rows remain unchanged. The transaction also records an import batch and minimized audit records, without including LRNs in event payloads. Existing student IDs and all guardian and financial relationships remain intact.

Preview tokens expire after 15 minutes, are bound to the authenticated actor and exact row payload, and include student-roster and academic-option hashes. Apply verifies the snapshots again while holding row locks. Stale or expired previews return HTTP 409 and must be previewed again. Repeating the same actor/idempotency key returns the saved result.

`student_import_batches` stores batch metadata, aggregate counts, a request hash and the idempotent result. Reusing an idempotency key with different rows or missing-student selections returns HTTP 409. Its `imported_by` reference is retained; the optional current school year is linked only when exactly one school year is marked current. The uploaded file itself is not stored.

## Validation evidence and remaining environment check

- Frontend focused tests cover CSV parsing, leading-zero text LRNs, field mapping, split-name combination, duplicate-header ambiguity, malformed quotes, and live versus MockDB selection.
- Backend feature tests cover read-only preview, create/update/reactivate/deactivate policy, idempotent replay, blocked-row presence, stale student and academic snapshots, and Registrar authorization.
- PHP syntax checks pass. At implementation time, the available CLI is PHP 8.3.37 while Composer requires PHP 8.4.1 or newer; Laravel feature tests therefore require rerunning in the supported PHP environment.
- The formal frontend audit checklist remains open until rendered, authenticated browser acceptance is completed.
