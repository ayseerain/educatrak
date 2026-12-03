# Live student masterlist import

- **Date:** December 3, 2026
- **Status:** Approved by the project owner in the current task
- **Authority:** User-approved implementation request based on the inspected CLINIQ Student List Import workflow, followed by the user's approval and answers to the four implementation questions.

## Decision

Implement the student masterlist import as a standalone Registrar page at `/student-import` for both the Live API workflow and the existing MockDB file-selection prototype. Keep its existing data behavior unchanged. Do not fall back to MockDB when a Live API request fails. Do not change the separate opening-balance ledger import. The former `/students/import` UI path redirects to `/student-import`.

Accept CSV and XLSX. Use the pinned `read-excel-file` browser parser for XLSX; parse CSV locally. Files are limited to 10 MiB and 5,000 data rows per worksheet. When a workbook has multiple non-empty worksheets, require the Registrar to select one. Do not infer missing LRN digits from numeric spreadsheet cells; LRNs must be exactly 12 digits and stored as text to preserve leading zeroes.

Map only the fields supported by the current student API: LRN, full name (or separate first/middle/last name columns combined without name correction), grade level, and section. The server validates LRN uniqueness, required names, and active grade/section relationships. A matched student is identified by LRN, retains the same internal ID, and may have grade and section updated; an incoming name never changes an existing student's name. New students are created Enrolled. A matched Inactive student is reactivated as Enrolled.

Preview is read-only. It identifies blocked rows, new/matched rows, and currently Enrolled students missing from the file. Missing-student selections start unchecked; only selected students become Inactive after final confirmation. The import never deletes a student or changes guardian links, guardian records, billing accounts, payments, receipts, balances, or other financial history. Guardian writes are deferred; the page directs staff to the student record for guardian follow-up.

The Live API is Registrar-only through `students.manage`. Preview tokens are actor-bound, short-lived and tied to the submitted rows, student roster and active academic options. Apply rechecks those snapshots in a transaction, locks the relevant records, records an idempotent import batch and audit events, and returns persisted result counts. A stale preview requires a new preview.

## Implementation references

- API, parsing, data flow, limits and validation: `../04-Development/Student-Masterlist-Import.md`.
- Routes: `POST /api/students/import/preview` and `POST /api/students/import/apply`.
- Batch storage: `student_import_batches`, created by `backend/database/migrations/2026_12_03_170000_create_student_import_batches_table.php`.
- Older MockDB-only decision: `2026-11-07-student-masterlist-import.md` remains historical for that phase; this decision supersedes it for current Live API behavior.
