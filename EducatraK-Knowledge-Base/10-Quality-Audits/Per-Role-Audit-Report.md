# Per-Role Audit Report

**Audit timestamp:** Thursday, November 26, 2026 — 08:55:47 +08:00  
**Repository:** `main` at `09edcddbc7f6689750bc1857130724b529be5fe2` (clean worktree)  
**Mode:** Static source/contract audit with frontend build and test evidence. This is not a deployed-database, production, or end-to-end audit.

## Scope and evidence limits

This is the first, read-only stage required at `07-AI-Agents/temp/Per-Role-Audit-Report-PRELIMINARY.md:141-146`. Its 33 items are at `:32-64`; D1-D4 are at `:15-18` and `:69-74`.

The frontend production build passed. The default `php` command is XAMPP PHP 8.3.37, which cannot boot the dependency lock; an explicitly selected installed PHP 8.4.28 ran the complete Laravel suite successfully. This is isolated test-suite evidence, not a deployed-database or backup-runtime audit. A local Vite browser check reached the session-restore error because the existing frontend `.env` selects live data without a runnable backend. No production data, migration, database schema, or backup operation was changed.

**Terms:** *confirmed* is demonstrated by current source or this run; *blocked* needs a policy decision; *unverified* needs runtime or owner-supplied synthetic expected data; *static conforming* is not runtime acceptance.

## Backup implementation follow-up — Thursday, December 03, 2026 — 15:10:25 Asia/Manila

The SA-03/ADM-09 findings below record the earlier history-only backup state and its then-current environment investigation. The user-approved Live API replacement now provides backup status/history, destination management and host-folder browsing, manual execution, manual verification, persisted schedule/sign-out settings, schedule catch-up/heartbeat, per-location results, audit events, dashboard/sidebar indicators, and retention. On December 3, 2026, all migrations ran on isolated MySQL 8.4.13.1, a fictional-data UI backup produced a checksum-matched ZIP, and a restore passed with 39 nonvolatile table counts matching the snapshot. Authenticated Administrator and Super Admin browser checks passed, including read-only controls and 390px overflow. Full Laravel tests passed 237/239 with two skips. Windows denied registering the temporary scheduler test task (`Access is denied`); no production scheduler was installed, so deployment recovery readiness remains unverified. See `04-Development/Backup-and-Recovery.md` and the current B09 tracker entry. Historical findings and validation records below are retained as dated evidence.

## Original-audit traceability

`PER ROLE AUDIT.md` is organised as five role rows rather than numbered items. The preliminary triage assigns the following stable IDs; this matrix confirms every original request has one entry below, including its affected role, route, and primary workstream.

| ID | Affected role | Route / surface | Classification |
| --- | --- | --- | --- |
| SA-01 | Super Admin | `/` dashboard: governance accounts | FE + BE |
| SA-02 | Super Admin | `/` dashboard: security/recent governance activity | FE + BE |
| SA-03 | Super Admin | `/admin/backup` | BE primary + FE diagnostic |
| ADM-01 | Administrator | `/` dashboard | FE + BE |
| ADM-02 | Administrator | `/admin/users`, Archived users | FE |
| ADM-03 | Administrator | `/settings/school`, Add school year | FE first; BE if reproduced |
| ADM-04 | Administrator | `/settings/school`, School years | FE |
| ADM-05 | Administrator | `/settings/school`, School years/terms | FE + conditional BE; term policy gate |
| ADM-06 | Administrator | `/settings/school`, Grades/sections | FE |
| ADM-07 | Administrator | `/settings/school`, Section actions | FE + conditional BE |
| ADM-08 | Administrator | `/settings/school`, Archived sections | FE + conditional BE |
| ADM-09 | Administrator | `/admin/backup` | BE primary + FE diagnostic; shared with SA-03 |
| CSH-01 | Cashier | `/students`, Status | FE |
| CSH-02 | Cashier | `/students`, LRN layout | FE |
| CSH-03 | Cashier | `/accounts`, Status | FE |
| CSH-04 | Cashier | `/accounts/:id`, Payments/Adjustments | FE + BE |
| CSH-05 | Cashier | `/payments/:id`, Audit trail | FE |
| CSH-06 | Cashier | `/payments/:id`, Receipt notification | FE |
| CSH-07 | Cashier | `/followup`, `/notifications`, delivery | Policy/config → FE + BE |
| CSH-08 | Cashier | Sidebar and `/followup`, page label | FE |
| CSH-09 | Cashier | `/import`, label | FE |
| CSH-10 | Cashier, Accounting | `/import`, `/import/:id`, rules | No policy change; QA only |
| ACC-01 | Accounting | `/` dashboard: collection trend | FE + BE |
| ACC-02 | Accounting | `/payments`, title | FE |
| ACC-03 | Accounting | `/settings/fees`, grade presentation | FE |
| ACC-04 | Accounting | `/settings/fees`, grade-fee badge | FE |
| ACC-05 | Accounting | `/settings/fees`, Deactivate action | FE |
| ACC-06 | Accounting | `/voids`, decision note | FE |
| ACC-07 | Accounting | `/voids`, request/history separation | FE first; BE if pagination/filtering requires |
| ACC-08 | Accounting | `/settings/school`, read-only parity | FE |
| ACC-09 | Accounting | `/reports`, `/reports/daily`, `/reports/monthly` | FE + BE |
| ACC-10 | Accounting | `/reports/outstanding` | FE first; BE if reproduced |
| AUD-01 | Auditor | `/` dashboard: recent audit activity | FE + BE |

## Item-by-item results

| ID | Result / severity | Evidence, expected vs. actual | Minimal next action / owner |
| --- | --- | --- | --- |
| SA-01 | **Fixed and verified — High** | `DashboardController::systemSummary()` now returns `staffAccounts` with active/inactive/privileged counts and the six frontend role keys; no names or account records are included. Isolated Laravel feature coverage uses fictional staff accounts. | FE contract fixture coverage remains a separate frontend task. |
| SA-02 | **Fixed and verified — High** | Super Admin now receives newest-first `recentAdministrativeActivity` and security-only `securityEvents`, each with only `id`, human-readable label, actor display name/`null`, and ISO timestamp. The role retains no financial dashboard fields. | FE contract fixture coverage remains a separate frontend task. |
| SA-03 | **Blocked shared incident — High** | Phase 2B proved the endpoint against the isolated migrated test schema, but the configured MySQL instance at `127.0.0.1:3306` refused the read-only `migrate:status` connection and no reported `42S22` message/column was available. | Deployment owner supplies the sanitized `42S22` error and matching disposable MySQL access; no migration or query change is justified yet. |
| ADM-01 | **Fixed and verified — High** | Administrator now receives the same staff aggregate, a current-year/grade-count/Cash-only configuration summary, administrative-only activity, and security-only activity. Financial audit activity is excluded from the Administrator projection. | FE contract fixture coverage remains a separate frontend task. |
| ADM-02 | **Unverified — Medium** | This is a rendered overflow claim (`PRELIMINARY.md:36`); source alone cannot prove it. | Browser-test Archived Users at desktop/tablet before layout edits. |
| ADM-03 | **Unverified — Medium** | Controlled date fields and changed-field serialization exist (`LiveSchoolStructurePage.tsx:71-80,181-185`); no browser/API reproduction was possible. | Reproduce payload first; BE only if API rejects/discards dates. |
| ADM-04 | **Confirmed — Medium** | Every school year maps into one grid (`LiveSchoolStructurePage.tsx:339-345`); no pager. | FE shared card pagination. |
| ADM-05 | **Blocked — High** | No Archive action exists (`LiveSchoolStructurePage.tsx:216-232`). D1 requires non-destructive archive but leaves lifecycle/dependent terms unresolved (`PRELIMINARY.md:15,69`). | Owner/BE approves archive/restore/correction invariants; never delete/cascade. |
| ADM-06 | **Confirmed — Medium** | All grades render in one table (`LiveSchoolStructurePage.tsx:297-317`), not D2's one-grade in-page navigation. | FE accessible selector/pager; no new route. |
| ADM-07 | **Blocked — Medium** | Sections have Edit only (`LiveSchoolStructurePage.tsx:308-314`); `active` is only an edit field (`:200-203`). | Decide archive/inactive, restore, student assignment effects. |
| ADM-08 | **Blocked — Medium** | No Archived sections tab (`LiveSchoolStructurePage.tsx:322-350`). | Same decision/API prerequisite as ADM-07. |
| ADM-09 | **Blocked shared incident — High** | Same `GET /api/backups` evidence and environment gate as SA-03. | One shared diagnosis with SA-03 once the matching disposable MySQL schema and sanitized error are available. |
| CSH-01 | **Confirmed — Medium** | Student status is plain text (`LiveStudentsPage.tsx:36`), not shared `StatusBadge`. | FE use status badge and test variants. |
| CSH-02 | **Confirmed — Low** | LRN is a separate column (`LiveStudentsPage.tsx:36`), unlike Accounts' student subline (`LiveBillingAccounts.tsx:45`). | Merge LRN/context below name; remove redundant column. |
| CSH-03 | **Confirmed — Medium** | Accounts use text `formatStatusLabel` (`LiveBillingAccounts.tsx:45`), not `StatusBadge`. | FE shared badge and variant test. |
| CSH-04 | **Already correct — High** | Phase 2B fixture verifies that `GET /api/billing-accounts/{id}` returns only that account's payment/adjustment rows, retains a voided historical row with its status, and leaves the account's authoritative paid total at the valid plus pending-void amount. | No backend correction, frontend change, or migration is indicated. |
| CSH-05 | **Confirmed — Low** | `entry.action.replace(/[._]/g, " ")` leaves an initial lower-case action (`LivePaymentsPage.tsx:185`). | Use tested display formatter. |
| CSH-06 | **Confirmed — Low** | Notification status is a lower card beside Audit trail (`LivePaymentsPage.tsx:185`), not a header summary widget. | Move truthful per-channel status beside existing summary metrics. |
| CSH-07 | **Blocked — High** | D4 expressly does not enable delivery (`PRELIMINARY.md:18,72`). | Owner/config/BE approval and non-production provider evidence first. |
| CSH-08 | **Confirmed — Low** | Workspace still says Follow-up (`RoleFollowupWorkspace.tsx:18-22`); sidebar retains the old overall label (`Sidebar.tsx:92`). | Rename page/sidebar overall label only; retain views/routes. |
| CSH-09 | **Confirmed — Low** | Sidebar says `Opening-balance import` (`Sidebar.tsx:72`); page title matches (`LedgerImportPages.tsx:133`). | Rename overall label to Import; retain explanatory content. |
| CSH-10 | **Static conforming** | UI states pending cutover/storage-only restrictions (`LedgerImportPages.tsx:99-110`); focused ledger-import frontend test passes. | No rule change; recheck after CSH-09 label edit. |
| ACC-01 | **Already correct — High** | Phase 2B fixture confirms Manila date grouping, range boundaries, valid/pending-void inclusion, voided exclusion, and omission of zero-collection dates. The omission matches the established chart response contract. | No backend correction, frontend change, or migration is indicated. |
| ACC-02 | **Confirmed — Low** | Accounting heading is `Payment review` (`LivePaymentsPage.tsx:128`). | Use Payments for both roles. |
| ACC-03 | **Confirmed — Medium** | One card per schedule (`LiveFinanceSettingsPage.tsx:141-143`); only items within one card paginate (`:154,187-200`). | One-grade in-page navigation; remove only redundant controls. |
| ACC-04 | **Confirmed — Low** | Schedule badge is beside Add fee item (`LiveFinanceSettingsPage.tsx:156-164`), not grade text. | Move badge next to grade label. |
| ACC-05 | **Confirmed — Low** | Deactivate is `variant="secondary"` (`LiveFinanceSettingsPage.tsx:194-197`). | Shared destructive variant with same confirmation/disabled states. |
| ACC-06 | **Confirmed — Medium** | Decision note form is inline in a table cell (`LiveVoidsPage.tsx:60-69`). | Shared modal preserving validation and guard. |
| ACC-07 | **Confirmed — Medium** | API returns all statuses (`VoidRequestController.php:20-31`); UI displays one mixed list (`LiveVoidsPage.tsx:21-23,48-76`). | Split Pending/History views; add API filter only if volume requires. |
| ACC-08 | **Static conforming** | Shared page accepts `editable` (`LiveSchoolStructurePage.tsx:322`) and says read-only when false (`:338`). | Browser-test Accounting role once backend runs. |
| ACC-09 | **Partially verified — High** | Phase 2B fixture proves `GET /api/reports/daily` totals/method/cashier breakdowns: valid and pending-void payments count, voided payments do not. The broader `/reports` KPI/monthly expectation has no backend route or approved expected fixture to assess. | Keep the daily endpoint unchanged; owner must define/approve the broader report KPI or monthly API contract before any new backend work. |
| ACC-10 | **Unverified — Medium** | Print gathers all pages (`LiveOutstandingReport.tsx:66-85`) and renders print primitives (`:105-110`); backend pagination exists (`OutstandingReportController.php:36-60`). | Browser-print a fictional multi-page report before duplicating implementation. |
| AUD-01 | **Fixed and verified — High** | Auditor now receives `recentAuditActivity` as a redacted newest-first audit projection; existing read-only dashboard aggregates are unchanged. | FE contract fixture coverage remains a separate frontend task. |

## Worklists and acceptance

### Frontend

1. Implement confirmed presentation items ADM-04/06, CSH-01/02/03/05/06/08/09, ACC-02/03/04/05/06/07 with the relevant shared EducatraK patterns.
2. Add dashboard response fixtures for populated/empty Super Admin, Administrator, and Auditor projections. Acceptance: no unauthorised financial or personal data appears.
3. Browser-test ADM-02/03 and ACC-08/10 at desktop/mobile against a runnable disposable backend. Acceptance: no unintended clipping and keyboard/focus behavior remains sound.

### Backend/database

1. **Complete:** added the authorized dashboard fields already expected by `frontend/src/api/dashboardTypes.ts:81-98`: `staffAccounts`, `recentAdministrativeActivity`, `securityEvents`, and `recentAuditActivity`. Controlled role-specific feature tests pass; matching FE contract fixtures remain frontend work.
2. Diagnose SA-03/ADM-09 only in a matching isolated environment. Acceptance: actual SQLSTATE column/connection/schema evidence, with no destructive migration command.
3. Reconcile CSH-04, ACC-01, and ACC-09 only against fictional expected cases. Acceptance: fixture parts, API response, and displayed totals agree; client code never synthesizes financial results.

## Decisions, privacy, and integrity

- D1 does not authorize deletion; school-year/term archive behavior stays blocked.
- D2 permits only same-page grade navigation; section archive/restore stays undecided.
- D3 permits no ledger rule change; only label change is in scope.
- D4 permits a label-only Notifications rename; delivery stays independently blocked.
- D5 fictional expected cases are required for data-correctness findings.

Dashboard projections must remain capability-filtered; backup diagnostics must not disclose paths/contents; financial widgets must not be client-reconciled; archive work must preserve originals and audit history.

## Validation record

| Check | Result | Detail |
| --- | --- | --- |
| `frontend/npm test` | **Fail: 293 passed, 4 failed** | The exact four failures and their provenance are documented below. |
| `frontend/npm run build` | **Pass** | TypeScript/Vite production build completed; existing >500 kB chunk warning. |
| `backend/php artisan test` via default `php` | **Unavailable** | PATH resolves `php` to `C:\xampp\php\php.exe` (PHP 8.3.37), below the PHP >=8.4.1 lock requirement. |
| Laravel suite via explicit PHP 8.4.28 | **Pass** | `C:\Users\ibasc\AppData\Local\Microsoft\WinGet\Packages\PHP.PHP.8.4_Microsoft.Winget.Source_8wekyb3d8bbwe\php.exe artisan test`: 220 passed, 2 skipped, 1,975 assertions. |
| Phase 2A dashboard feature tests via explicit PHP 8.4.28 | **Pass** | `DashboardTest.php`: 8 tests, 93 assertions, on isolated Laravel test storage using fictional records. |
| Phase 2A full Laravel suite via explicit PHP 8.4.28 | **Pass** | 223 tests passed, 2 skipped, 2,007 assertions. Pint formatted the modified PHP test. |
| Vite browser inspection, `/login`, 1440/768/390 | **Unavailable for role audit** | Existing live-data configuration had no runnable backend, leaving session-restore error state only. |

## Frontend test-failure review

The focused run `npx vitest run src/test/operations.test.tsx src/test/liveVoids.test.tsx` confirmed exactly four failures (63 tests passed).

| Test | Status | Evidence and interpretation |
| --- | --- | --- |
| `operations.test.tsx` — `shows all mock accounts permitted to the signed-in administrator and centers Actions` | **Pre-existing** | Already tracked in `Issues-and-TODOs.md` as one of three failures observed at clean HEAD. It expects a `text-center` class on the Actions header; current compact-table presentation is left-aligned. This is a UI-contract/test reconciliation item, not evidence that live user management is broken. |
| `operations.test.tsx` — `aligns status heading and values on configuration pages` | **Pre-existing** | Also in that existing tracker entry. The query assumes exactly one `Status` header, but the rendered test composition contains more than one; this is a test-scoping/assertion issue until browser evidence establishes a user-facing alignment defect. |
| `operations.test.tsx` — `makes a grade registered in School Settings available to the fee-item dropdown` | **Pre-existing** | Also tracked. It expects a mutable mock grade-level option that the current canonical-grade model no longer exposes. Determine whether the test should be retired/rewritten or a genuine mock workflow was lost; do not infer a live backend defect. |
| `liveVoids.test.tsx` — `loads persisted requests and posts an Accounting decision with a note` | **Newly discovered stale test expectation** | The assertion at `frontend/src/test/liveVoids.test.tsx:47` requires lowercase `approved`. Current source formats status with `formatDisplayLabel` (`LiveVoidsPage.tsx:61`), introduced by `737262c` on November 25, 2026; the test line dates to October 25. The DOM contains `Approved`, matching the newer display rule. This is a test-maintenance defect, not evidence that void approval failed. |

## PHP executable review

| Executable | Version / configuration | Suitability |
| --- | --- | --- |
| `C:\xampp\php\php.exe` | PHP 8.3.37; first PHP directory on PATH; `mbstring`, OpenSSL, `pdo_mysql`, and `pdo_sqlite` loaded. | Does **not** satisfy `~8.4.1`. This is why unqualified `php artisan test` fails. |
| `C:\xampp\php\windowsXamppPhp\php.exe` | PHP 8.3.37 with no loaded `php.ini`. | Does **not** satisfy requirement; do not use for project validation. |
| `C:\Users\ibasc\AppData\Local\Microsoft\WinGet\Packages\PHP.PHP.8.4_Microsoft.Winget.Source_8wekyb3d8bbwe\php.exe` | PHP 8.4.28; `mbstring`, OpenSSL, `pdo_mysql`, and `pdo_sqlite` loaded. | Satisfies the Composer requirement and passed the full Laravel suite when invoked explicitly. |

No PATH, PHP configuration, package, or system installation was changed. The PATH ordering, not a missing suitable PHP installation, is the immediate cause of the default-command failure.

## Phase 2A backend diagnostic — Thursday, November 26, 2026 — 09:33:40 +08:00

This follow-up was read-only apart from the isolated Laravel test database. It did not reproduce or implement the remaining items.

| Remaining ID(s) | Reproduction / root cause | API and migration assessment | Required next action |
| --- | --- | --- | --- |
| SA-03, ADM-09 | Not reproducible without the reported sanitized SQLSTATE, connection target, and a matching disposable MySQL schema. Source and the additive migration both contain `trigger`, `started_at`, and `checksum_sha256`; SQLite tests exercise backup history/service paths but cannot establish deployed MySQL schema state. | No contract change or migration is justified. | Deployment owner supplies the redacted error and a disposable matching MySQL database; inspect `migrate:status` and `backup_records` schema there. |
| ADM-03 | No HTTP failure has been reproduced; existing source serializes changed date fields. The audit finding remains browser/frontend-first. | Existing API is sufficient on current evidence; no migration. | Reproduce an actual rejected or discarded request before backend work. |
| ADM-05, ADM-07, ADM-08 | Intentionally not reproduced: durable school-year/term and section archive/restore semantics remain owner-policy gated. | A migration/API write may be required once the missing lifecycle invariants are approved; none is authorized now. | Owner resolves archive state, restore/correction, dependency, and term rules. |
| CSH-04 | `BillingAccountController::show()` already returns account-scoped fee, installment, payment, adjustment, and activity projections; the focused synthetic read tests pass. No audit-supplied expected widget values exist to prove an error. | Existing contract is sufficient for the inspected fields; no migration. | Supply a fictional expected account/widget case before changing financial projections. |
| CSH-07 | Delivery guards deliberately refuse policy-disabled sending/retry; focused tests pass. No provider/configuration defect was reproduced. | Existing guarded contract is sufficient; no migration. | Owner/deployment approval and non-production provider evidence before delivery diagnosis. |
| CSH-10 | Owner direction is no ledger-import rule change. | No contract or migration change. | Preserve the approved storage-only conversion policy; report only a separately reproducible defect. |
| ACC-01, ACC-09 | Focused daily/outstanding-report tests pass with fictional records, but D5 expected KPI cases are absent, so no accuracy defect or root cause is established. | No migration or contract change is justified. | Owner supplies fictional expected collection/report cases for a separate comparison. |
| ACC-10 | The endpoint retains stable paginated outstanding rows; the claimed problem is browser print behavior and was not reproduced here. | Existing backend pagination contract is sufficient on current evidence; no migration. | Browser-print a fictional multi-page report before any backend change. |

## Conclusion

The verified dashboard response-contract defects **SA-01, SA-02, ADM-01, and AUD-01 are remediated and feature-tested**. The remaining backup, financial-correctness, delivery, print, and lifecycle items stay unimplemented because the diagnostic phase did not produce the required runtime evidence or owner policy approval. Fifteen frontend presentation gaps remain outside this backend-only phase.

## Phase 2B backend/database diagnostic investigation — Thursday, November 26, 2026 — 09:52:51 +08:00

All test records below are isolated, fictional Laravel test records. This diagnostic added no application correction, migration, real-data write, role/capability change, or frontend change.

| Classification | Issue | Investigation, reproduction, and root cause | Files and endpoint | Minimum correction / client impact | Database impact, approval, and evidence limits |
| --- | --- | --- | --- | --- | --- |
| **BLOCKED** | SA-03, ADM-09 — backup SQLSTATE | Inspected `BackupController`, `BackupRecord`, the original operations-table migration, and the additive backup-detail migration. The isolated migrated test schema successfully returned `trigger`, `result`, `size_bytes`, `checksum_sha256`, `started_at`, and `completed_at` from `GET /api/backups`. The configured development MySQL `migrate:status` was read-only but failed before schema inspection: `SQLSTATE[HY000] [2002]` connection refused at `127.0.0.1:3306`; local ports 3306 and 3399 were closed. The reported `SQLSTATE[42S22]`, its redacted SQL, and missing-column name were not available, so no missing column, stale schema, or bad query is confirmed. | `backend/app/Http/Controllers/Api/BackupController.php`; `backend/app/Models/BackupRecord.php`; `backend/database/migrations/2026_10_09_062801_create_educatrak_operations_tables.php`; `backend/database/migrations/2026_11_23_214959_add_attempt_details_to_backup_records_table.php`; `GET /api/backups`. | Make no code or frontend change. If matching evidence proves the additive migration is absent, use the approved deployment procedure to apply it; if it proves a different column/query mismatch, make only that focused correction. | No migration is authorized or required on present evidence. Requires deployment-owner approval/access to a disposable matching MySQL schema and sanitized `42S22` output. The isolated SQLite test cannot establish an office/development MySQL migration state. |
| **ALREADY CORRECT** | CSH-04 — cashier account Payments and Adjustments | A fictional current account had valid 10,000, pending-void 2,000, and voided 5,000 centavo payments; a prior-year account had a separate 50,000-centavo payment. The detail response had exactly the current account's three payment rows, no prior-year row, and `totalPaidCents` 12,000 (valid plus pending-void). It had exactly two current adjustments totaling -2,000 and excluded a prior-year adjustment. The retained voided row is correct historical detail; it is not counted into the tested authoritative total. | `backend/app/Http/Controllers/Api/BillingAccountController.php`; billing-account/payment/adjustment relationships; `GET /api/billing-accounts/{billingAccount}`. | None. The API returns individual raw payment/adjustment history plus the authoritative account total, which is sufficient for the existing consumer. | No migration, policy, role, or frontend change. Evidence covers account isolation, historical/current account separation, and statuses; it does not invent a new aggregate-widget contract. |
| **ALREADY CORRECT** | ACC-01 — accounting collection trend | With a fixed Manila now of 2026-10-24, the last-seven-days fixture returned 1,200 on Oct 18, 2,200 pending-void on Oct 20, and 3,000 on Oct 24. It excluded an Oct 17 out-of-range record and a 500-centavo voided record. `paid_on` is a date and the controller uses Manila's business date/range. It returns only collection dates, not synthetic zero days; that matches the established chart response shape and frontend mock behavior. | `backend/app/Http/Controllers/Api/DashboardController.php`; `backend/app/Models/Payment.php`; `GET /api/dashboard?range=last_7_days`. | None. Do not add zero periods or a current-school-year restriction without an approved API/business rule. | No migration, frontend change, or owner approval is required for the verified current contract. Zero-period materialization would be a separately approved contract change. |
| **ALREADY CORRECT / UNVERIFIED** | ACC-09 — accounting reports | For 2026-10-24, fictional payments of valid 10,000, pending-void 2,000, voided 5,000, and valid 7,000 produced daily total 19,000; method count 3; cashier totals 12,000 and 7,000. The response retains four detail rows but excludes the voided row from aggregates, consistent with the approved report rule. A next-day 9,000 payment did not affect that date. Route inspection found daily, outstanding, and student-statement APIs; no monthly API route exists. Therefore the daily financial-summary portion is verified, while a broader `/reports` KPI/monthly defect cannot be assessed without an approved expected contract or case. | `backend/app/Http/Controllers/Api/DailyReportController.php`; `backend/app/Http/Controllers/Api/OutstandingReportController.php`; `backend/routes/api.php`; `GET /api/reports/daily`. | No change to the verified daily API. Owner must define the intended report KPI/monthly server contract before any new endpoint or calculation is proposed; frontend change is not presently required. | No migration or accounting-policy change. Owner approval is required only for a new/changed broader report contract. The daily fixture does not claim to validate an unspecified monthly report. |

### Phase 2B test evidence

- Explicit PHP 8.4.28: `tests/Feature/PerRoleAuditDiagnosticTest.php`, `BackupReadTest.php`, `BillingAccountReadTest.php`, `DashboardTest.php`, `DailyReportTest.php`, and `OutstandingReportTest.php` — **30 passed, 265 assertions**.
- Pint: `vendor/bin/pint --dirty --format agent` — **passed**.
- Explicit PHP 8.4.28 full Laravel suite after the diagnostic test addition — **225 passed, 2 skipped, 2,040 assertions**.
- MySQL schema inspection: `artisan migrate:status --no-interaction` was read-only and **blocked by refused connection**, not by a migration finding. Neither local MySQL test port 3306 nor the previously used disposable port 3399 was listening.

### Phase 2B disposition

- **VERIFIED — Ready for Phase 2C:** none. No defect was reproduced that warrants a correction.
- **BLOCKED — Requires approval or environment access:** SA-03 and ADM-09 require sanitized `42S22` evidence and access to an approved disposable MySQL schema matching the failing environment.
- **UNVERIFIED — Insufficient evidence:** the broader ACC-09 report KPI/monthly expectation lacks an approved backend contract or expected fictional cases.
- **ALREADY CORRECT — No change necessary:** CSH-04; ACC-01; the daily-report portion of ACC-09.

## Phase 3 frontend remediation — Thursday, November 26, 2026 — 10:30:34 +08:00

Frontend-only implementation and focused synthetic-data tests were completed. No Laravel, database, migration, role/capability, ledger-import-rule, or real-record change was made. Browser verification remains unavailable because this workspace has no runnable authenticated live backend; component coverage and the production build were used instead.

| ID | Phase 3 status | Frontend outcome / evidence |
| --- | --- | --- |
| SA-01 | **Already correct** | Existing Super Admin dashboard consumes the verified `staffAccounts` projection; dashboard tests pass. |
| SA-02 | **Already correct** | Existing redacted governance/security activity projections render with empty states. |
| SA-03 | **Blocked by environment** | Accurate backup failure treatment remains dependent on the unresolved backend SQLSTATE/schema evidence. |
| ADM-01 | **Already correct** | Existing Administrator dashboard consumes the verified staff/configuration/activity projections. |
| ADM-02 | **Still unverified** | Shared compact `TableActionButton`/scroller already applies; browser viewport evidence remains required. |
| ADM-03 | **Still unverified** | Controlled `YYYY-MM-DD` fields and changed-field serialization remain; no rejected live request was reproduced. |
| ADM-04 | **Completed and verified** | School-year cards now use shared client pagination. |
| ADM-05 | **Blocked by policy/backend** | No durable archive/restore contract; no fake archive UI added. |
| ADM-06 | **Completed and verified** | School Settings now displays one selected grade table through an accessible in-page selector. |
| ADM-07 | **Blocked by policy/backend** | Section archive/restore lifecycle remains undecided; existing edit/active control is preserved. |
| ADM-08 | **Blocked by policy/backend** | No fake archived-section view added without persistence semantics. |
| ADM-09 | **Blocked by environment** | Same backup dependency as SA-03. |
| CSH-01 | **Completed and verified** | Student enrollment values render through `StatusBadge`. |
| CSH-02 | **Completed and verified** | LRN is now the student-name subline; the redundant column is removed while search remains unchanged. |
| CSH-03 | **Completed and verified** | Account-list financial status now uses the shared `StatusBadge`; focused billing-account tests and the production build pass. |
| CSH-04 | **Already correct** | Phase 2B verified account detail/API scoping and totals; no client correction needed. |
| CSH-05 | **Completed and verified** | Payment audit keys are normalized for display only (`Payment recorded`), retaining stored keys. |
| CSH-06 | **Completed and verified** | Truthful per-channel receipt statuses now appear beside the payment summary metrics; no notification field or delivery behavior changed. |
| CSH-07 | **Blocked by policy/configuration** | Delivery gates and truthful status behavior remain unchanged. |
| CSH-08 | **Completed and verified** | Overall sidebar/page workspace name is Notifications; `/followup`, tabs, and compatibility behavior remain unchanged. |
| CSH-09 | **Completed and verified** | Cashier entry label is Import while opening-balance explanatory context remains. |
| CSH-10 | **Already correct** | No ledger-import behavior changed. |
| ACC-01 | **Already correct** | Phase 2B verified chart contract; existing consumer needs no change. |
| ACC-02 | **Completed and verified** | Accounting heading/navigation now use Payments. |
| ACC-03 | **Completed and verified** | Fee schedules now show one selected grade/school-year grouping in place. |
| ACC-04 | **Completed and verified** | Schedule status badge is adjacent to the selected grade heading. |
| ACC-05 | **Completed and verified** | Fee-item Deactivate now uses the shared destructive table action treatment. |
| ACC-06 | **Completed and verified** | Void decisions use an accessible Radix confirmation dialog with preserved note validation and mutation path. |
| ACC-07 | **Completed and verified** | Pending requests and immutable Void history are separate, counted `ViewTabs` views. |
| ACC-08 | **Already correct** | Shared School Settings remains read-only when `editable` is false. |
| ACC-09 | **Blocked by contract** | Daily figures are verified; unspecified KPI/monthly behavior remains unimplemented. |
| ACC-10 | **Still unverified** | Existing print pathway remains; browser print-preview of a live multi-page fixture is unavailable. |
| AUD-01 | **Already correct** | Auditor dashboard consumes the redacted recent-audit projection. |

### Phase 3 validation

- Focused Vitest suite for the changed dashboard-adjacent, school, finance, student, payment, void, notification, and import screens: **56 passed**.
- Full Vitest: **294 passed, 3 failed**. The remaining failures are the previously tracked unrelated MockDB assertions in `operations.test.tsx` (Actions alignment, repeated Status-header query, and obsolete mutable-grade fixture).
- `npm run build`: **passed** after the implementation (existing chunk-size warning only).

## Phase 4 final per-role verification — Thursday, November 26, 2026 — 14:20:44 +08:00

Phase 4 re-ran the completed frontend and backend evidence using the current worktree. The former `operations.test.tsx` failures were evaluated against the approved compact-action and canonical-grade requirements, then replaced with stronger assertions of the current behavior: action groups are intentionally start-aligned while labels expand; configuration-list status assertions are scoped to their table; and the fee editor offers only the predefined Kinder–Grade 12 set. No application behavior, API contract, permission, migration, financial rule, or real record changed for this test reconciliation.

| ID | Final status | Verification evidence / remaining condition |
| --- | --- | --- |
| SA-01 | **Verified** | PHP 8.4.28 dashboard feature/full-suite coverage and frontend dashboard suite confirm the role-safe staff aggregate. |
| SA-02 | **Verified** | PHP role-scoped activity projection coverage and frontend dashboard rendering pass. |
| SA-03 | **Blocked — environment** | `127.0.0.1:3306` is unavailable; no sanitized `SQLSTATE[42S22]` or matching disposable MySQL schema exists. |
| ADM-01 | **Verified** | Role-safe dashboard configuration/activity fields pass PHP and frontend dashboard coverage. |
| ADM-02 | **Unverified — browser runtime** | No authenticated browser runner or live backend is available for representative viewport interaction. |
| ADM-03 | **Unverified — browser/runtime** | Controlled date/request tests exist, but a live authenticated date-selection request cannot be made without the safe backend environment. |
| ADM-04 | **Verified** | `liveSchoolStructure.test.tsx` verifies school-year pagination behavior. |
| ADM-05 | **Blocked — policy/backend** | Durable archive/restore, correction, dependency, and term semantics remain undecided. |
| ADM-06 | **Verified** | Focused school-structure coverage verifies one selected grade on the same page. |
| ADM-07 | **Blocked — policy/backend** | Section archive/restore semantics and student-assignment effects are not approved. |
| ADM-08 | **Blocked — policy/backend** | No approved persisted archived-section view exists. |
| ADM-09 | **Blocked — environment** | Same missing SQLSTATE/schema evidence as SA-03. |
| CSH-01 | **Verified** | Student status badge coverage passes. |
| CSH-02 | **Verified** | Student LRN/name presentation coverage passes. |
| CSH-03 | **Verified** | Billing-account shared status-badge coverage passes. |
| CSH-04 | **Verified** | Isolated PHP fictional-data diagnostic verifies account scoping and payment/adjustment totals. |
| CSH-05 | **Verified** | Payment-detail audit label rendering coverage passes. |
| CSH-06 | **Verified** | Payment-detail tests confirm existing per-channel notification status presentation. |
| CSH-07 | **Blocked — policy/configuration** | Delivery remains intentionally gated; no provider/configuration authorization exists. |
| CSH-08 | **Verified** | Notification workspace tests retain the two subviews and routes under the approved top-level name. |
| CSH-09 | **Verified** | Ledger-import tests and UI labels retain the Import title without rule changes. |
| CSH-10 | **Verified** | Ledger-import suite confirms approved cutover and storage-only safeguards remain intact. |
| ACC-01 | **Verified** | Isolated PHP diagnostic and dashboard/frontend tests confirm the established Manila trend contract. |
| ACC-02 | **Verified** | Payments naming is covered by operations/frontend tests. |
| ACC-03 | **Verified** | Finance-settings tests verify selected-grade schedule presentation. |
| ACC-04 | **Verified** | Finance-settings status presentation tests pass. |
| ACC-05 | **Verified** | Destructive fee action presentation and existing safeguards remain covered. |
| ACC-06 | **Verified** | Void decision dialog workflow passes focused coverage. |
| ACC-07 | **Verified** | Pending/history tab separation and history presentation pass focused coverage. |
| ACC-08 | **Verified** | Read-only Accounting School Settings behavior passes focused coverage. |
| ACC-09 | **Blocked — report contract** | Daily report behavior is verified; no approved broader KPI/monthly API contract or fictional expected case exists. |
| ACC-10 | **Unverified — print runtime** | Component/print-path tests pass, but no browser print preview against a fictional multi-page live report was possible. |
| AUD-01 | **Verified** | PHP role-safe audit projection and frontend dashboard coverage pass. |

### Phase 4 validation

- `frontend/npx vitest run --silent src/test/operations.test.tsx`: **65 passed**.
- Full `frontend/npm run test -- --run --silent`: **44 files, 297 tests passed**.
- `frontend/npm run build`: **passed**; Vite retained its existing >500 kB chunk-size warning.
- Explicit PHP 8.4.28 `backend/artisan test`: **225 passed, 2 skipped, 2,040 assertions**.
- `git diff --check`: **passed**.
- Authenticated browser verification: **unavailable**. `frontend/.env` targets `http://127.0.0.1:8000`; TCP ports 8000 and 3306 were both closed, the repository has no installed Playwright/browser runner, and creating a migrated runtime database is outside this phase's no-migration boundary.

### Blocker disposition and next action

| Issues | Current blocker | Required owner/environment input | Safe eventual resolution |
| --- | --- | --- | --- |
| SA-03, ADM-09 | Backup SQLSTATE is not reproducible. | Sanitized `42S22` message/column and approved matching disposable MySQL access. | Diagnose schema/query mismatch first; only then propose a focused backend or migration correction. |
| ADM-05, ADM-07, ADM-08 | Archive intent lacks durable lifecycle details. | Archive state, restore/correction, dependencies, current-year and term behavior, and student-assignment rules. | Add the smallest persisted backend/frontend archive workflow only after approval. |
| CSH-07 | Delivery deliberately remains disabled. | Owner/configuration approval and non-production provider evidence. | Verify guarded delivery end-to-end without bypassing policy. |
| ACC-09 | Broader report KPI/monthly expectation is unspecified. | Approved response contract and deterministic fictional expected cases. | Add or change only the contracted reporting API/client behavior. |
| ADM-02, ADM-03, ACC-10 | No safe authenticated browser environment. | Disposable backend with fictional accounts plus browser runner. | Test desktop/mobile action layout, date payload/retention, and multi-page print preview before classifying verified. |

## Phase 5A isolated runtime readiness — Thursday, November 26, 2026 — 15:10:56 +08:00

This is a read-only readiness check and proposed setup. No database, migration, seed, server, browser session, or real record was created or changed. ADM-02, ADM-03, and ACC-10 remain runtime-unverified.

| Check | Observed result |
| --- | --- |
| Runtime | Explicit WinGet PHP `C:\Users\ibasc\AppData\Local\Microsoft\WinGet\Packages\PHP.PHP.8.4_Microsoft.Winget.Source_8wekyb3d8bbwe\php.exe` is 8.4.28 with `pdo_sqlite`, `sqlite3`, and `pdo_mysql`. Composer 2.11.2 is installed, but its default PHP is XAMPP 8.3.37; use the explicit PHP for Artisan. |
| Dependencies | `backend/vendor/autoload.php` and `frontend/node_modules/vite` exist; Node 26.13.1 and npm 11.20.0 are installed. |
| Existing configuration | `frontend/.env` selects live mode and `http://127.0.0.1:8000`; `backend/.env` selects MySQL port 3306. No Laravel config cache exists. TCP ports 8000, 3306 and 5173 were closed during this check. The configured MySQL connection therefore has no listener; credentials were not inspected or displayed. |
| Isolated storage | PHPUnit already runs migrations against SQLite `:memory:` and the PHP 8.4 suite passed in Phase 4. A persistent, distinct SQLite file is suitable for the browser routes; the production MySQL backup `42S22` incident still requires a matching disposable MySQL instance. |
| Fictional accounts | `DatabaseSeeder` calls `DemoDataSeeder`, which creates `sample.admin`, `sample.accounting`, and other fictional role users plus three fictional billing accounts. Its sample password is defined in source and must be used only against the disposable database. Three accounts do not establish a multi-page outstanding print case; additional fictional factory records are required for that scenario after approval. |

### Proposed disposable setup — awaiting explicit approval

Target only `C:\Users\ibasc\AppData\Local\Temp\educatrak-phase5a-browser\browser.sqlite`. The folder and file did not exist during inspection. Before creating them, resolve and recheck this exact path and ensure it is not an existing database. Run all backend commands from `D:\ibasc\Desktop\PROJECTS\educatrak\backend` in one dedicated PowerShell session. These commands are **proposed, not executed**:

```powershell
$testDir = 'C:\Users\ibasc\AppData\Local\Temp\educatrak-phase5a-browser'
$testDb = Join-Path $testDir 'browser.sqlite'
if (Test-Path -LiteralPath $testDir) { throw 'Disposable target already exists; inspect before proceeding.' }
New-Item -ItemType Directory -Path $testDir | Out-Null
New-Item -ItemType File -Path $testDb | Out-Null
$php84 = 'C:\Users\ibasc\AppData\Local\Microsoft\WinGet\Packages\PHP.PHP.8.4_Microsoft.Winget.Source_8wekyb3d8bbwe\php.exe'
$env:APP_ENV = 'local'
$env:APP_DEBUG = 'false'
$env:APP_KEY = 'base64:' + [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$env:APP_URL = 'http://127.0.0.1:8000'
$env:DB_CONNECTION = 'sqlite'
$env:DB_DATABASE = $testDb
$env:DB_URL = ''
$env:SESSION_DRIVER = 'database'
$env:CACHE_STORE = 'database'
$env:QUEUE_CONNECTION = 'sync'
$env:MAIL_MAILER = 'array'
& $php84 artisan migrate --force --no-interaction
& $php84 artisan db:seed --class=DemoDataSeeder --force --no-interaction
& $php84 artisan serve --host=127.0.0.1 --port=8000 --no-interaction
```

The separate frontend process may use the existing `frontend/.env`: run `npm run dev -- --host 127.0.0.1 --port 5173` from `frontend/`. Confirm the backend `/up` health route, fetch Sanctum CSRF cookie, sign in using a fictional seeder account, and verify role-limited API responses before exercising the audit screens. Do not use an existing database or real credentials. If extra print rows are needed, add only fictional accounts to this isolated file, using existing factories or approved application actions.

After testing, stop both servers and all processes holding the disposable SQLite file. Verify `$testDir` resolves to the exact folder above and contains only the test database plus its SQLite sidecar files; remove that folder with PowerShell `Remove-Item -LiteralPath $testDir -Recurse` only after this check. Keep the existing `backend/.env`, `frontend/.env`, and development MySQL database unchanged. A browser automation package is not installed in the frontend; use a manual authenticated browser checklist or obtain separate approval for an installation.

The manual checklist is: ADM-02 inspect archived users and action expansion at widths 1440/1366/768/390, keyboard focus and horizontal scrolling; ADM-03 choose synthetic dates, inspect the network request body and response, refresh, and check locked-year constraints; ACC-10 print a synthetic multi-page outstanding report, compare on-screen/export/print records, school year, LRN, balances, headers, wrapping, and page breaks. None of these browser outcomes is currently verified.

## Phase 5B runtime evidence and manual acceptance handoff — Thursday, November 26, 2026 — 16:59:17 +08:00

The owner approved only `C:\Users\ibasc\AppData\Local\Temp\educatrak-phase5a-browser\browser.sqlite`. It did not exist at the preflight check. A separate `backend/.env.phase5a` explicitly selected SQLite at that path; Laravel `config:show` confirmed `database.default = sqlite` and the absolute SQLite path before any migration. PHP 8.4.28 successfully ran the 19 repository migrations and `DemoDataSeeder`. No `migrate:fresh`, reset, MySQL connection, or real database command ran. The temporary configuration was subsequently removed. The original `backend/.env` and `frontend/.env` hashes remain respectively `417DD0E425195B3214DA076EFEC1D92243B7A7D185999702AC7F33086C4190F1` and `4145075EDFFEDAE5A0A1B64E43A9F0DA4FA3DDC7ED81E80BF392706D32765107`, identical to preflight. This proves this task did not edit those configuration files; it does not establish the state of any other process's database.

On the disposable database, the fictional Administrator authenticated through Sanctum (204 CSRF, 200 login), read the users and school-year APIs, created `SY 2030-2031 (Phase 5A sample)` with `2030-06-01` and `2031-05-31`, and read those same dates after a fresh GET. The seeded 2026–2027 year reported `datesLocked: true`; attempting to change its start date returned 422 and retained `2026-06-01`. A fictional Accounting Officer authenticated (200), read `GET /api/reports/outstanding` (three rows with student/LRN/school-year/balance fields), and was denied `GET /api/admin/users` (403). One first write returned 419 because login rotated the CSRF token; obtaining a fresh cookie before the successful write resolved it. These are HTTP/API checks, **not browser calendar, responsive, or print-preview results**. No screenshots of authenticated screens were captured.

| ID | Current status | What still needs a browser |
| --- | --- | --- |
| ADM-02 | **Runtime-unverified** | Administrator Archived Users at widths 1440, 1366, 768, 390; hover/focus expansion, accessible names, click targets and overflow. No archived sample row was prepared. |
| ADM-03 | **Runtime-unverified; API persistence and locked-date guard verified** | Native calendar choice, controlled input display, actual browser request payload, save/refresh interaction and date constraints. |
| ACC-10 | **Runtime-unverified; report API access verified** | Print action/preview, print-only document, formatting and multiple pages, and comparison with displayed/exported data. The seeder has only three outstanding accounts, insufficient for a multi-page report. |

### Safety and cleanup status

The two processes started for this task (backend PID 26844 and frontend PID 10916, including their children) are stopped. A different backend process (PID 21644) and frontend Vite process (PID 13048), started later from VS Code terminals, were observed responding on ports 8000 and 5173; their database configuration is **unknown**, and they were left running. Do not assume those listeners use the disposable SQLite file. The temporary Laravel `.env.phase5a` file is absent. The approved SQLite file remains (462,848 bytes), along with four task-created logs in the same temporary folder: `backend.stdout.log` (1,758 bytes), `backend.stderr.log` (0), `frontend.stdout.log` (160), and `frontend.stderr.log` (0). A direct read-only SQLite count returned five fictional users, three fictional students, three fictional billing accounts, zero payments, and two school years; the second year was created during this test. A scan of those four logs found no credential-like markers. Laravel also reused pre-existing `sf_proc_00.out`/`.err` files outside this folder; they predate this task and must not be deleted as task artifacts.

Automated cleanup was attempted first with PowerShell `Remove-Item -LiteralPath $testDir -Recurse`, then against the single validated `browser.sqlite` target. Both commands were rejected **before execution** by the tool's execution policy. No other deletion method was attempted. The SQLite file and four logs require owner cleanup after any manual testing. The prior Phase 5A proposal above is historical; its PowerShell `RandomNumberGenerator.GetBytes(32)` expression is unsupported in this Windows PowerShell process and should not be copied for a restart.

### Manual browser verification, in order

1. Inspect any process already using ports 8000 or 5173. The VS Code terminal processes noted above are not this task's servers. Confirm their environment before using them; stop them through their owning terminals if necessary. Do not sign in or issue audit writes against an unverified server.
2. If restarting the approved SQLite environment, verify the exact database file still exists, that `backend/.env.phase5a` does **not** exist, and that `backend/bootstrap/cache/config.php` is absent. Create only a temporary `.env.phase5a` with `APP_ENV=phase5a`, `APP_DEBUG=false`, `APP_URL=http://127.0.0.1:8000`, `DB_CONNECTION=sqlite`, `DB_DATABASE=C:/Users/ibasc/AppData/Local/Temp/educatrak-phase5a-browser/browser.sqlite`, `DB_URL=` (empty), `SESSION_DRIVER=database`, `CACHE_STORE=database`, `QUEUE_CONNECTION=sync`, `MAIL_MAILER=array`, and `SANCTUM_STATEFUL_DOMAINS=127.0.0.1:5173,localhost:5173`. In the same backend PowerShell session set `$env:APP_ENV='phase5a'`; generate a temporary app key using `$bytes=New-Object byte[] 32; $rng=[Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($bytes); $rng.Dispose(); $env:APP_KEY='base64:'+[Convert]::ToBase64String($bytes)`. Use the explicit PHP 8.4.28 executable listed above. Run `& $php84 artisan config:show database.default` and `& $php84 artisan config:show database.connections.sqlite.database`; confirm `sqlite` and the exact absolute approved path **before** `& $php84 artisan serve --host=127.0.0.1 --port=8000 --no-interaction`. Do not re-run migration or seeding on the existing file. In a separate frontend terminal run `npm run dev -- --host 127.0.0.1 --port 5173`. No further authorization is needed to resume using only this previously approved database, but never overwrite it or use an unverified listener.
3. Visit `http://127.0.0.1:5173/login` in a private browser profile. Use only the fictional `sample.admin` account for `/admin/users` and `/settings/school`, then `sample.accounting` for `/reports/outstanding`; obtain the fictional password from `backend/database/seeders/DemoDataSeeder.php` locally. Do not enter real credentials or include the password in screenshots, logs, or issue reports. Verify each role reaches only its permitted screens.
4. **ADM-02:** In `/admin/users`, select Archived Users. If empty, create and archive a disposable fictional user through the normal Administrator workflow first. At viewport widths 1440, 1366, 768, and 390, check that the table scrolls within its card, the document has no unintended horizontal overflow, and Restore/other actions have readable labels on hover and keyboard focus, usable click targets, and correct accessible names. Record the viewport width and screenshot of the table/action state, with only fictional identities visible.
5. **ADM-03:** In `/settings/school`, add a nonoverlapping fictional year (avoid the already-created 2026–2027 and 2030–2031 examples). Choose dates with the browser calendar, check that the inputs retain the chosen `YYYY-MM-DD` values, and inspect the Network tab POST body/response. Refresh and verify the saved dates. Attempt a date edit on the seeded 2026–2027 year: its date inputs should be disabled because billing accounts lock them. Record chosen dates, request/response status, refreshed display, browser/OS and screenshot of the form; omit cookies and credentials.
6. **ACC-10:** In `/reports/outstanding`, confirm the three seeded fictional rows and compare their LRN, school year and balances with the exported CSV. To establish a multi-page print result, first add at least 51 additional fictional outstanding accounts using an isolated fixture/factory or approved application flow; the present three rows cannot prove page breaks. Click Print Report, inspect preview headers, footer, names/LRNs, totals, column wrapping and page breaks, and compare all rows and totals against on-screen/exported data. Save a screenshot or PDF of a fictional-only print preview; do not claim a multi-page pass until the fixture and preview are actually inspected.
7. For failures, record issue ID, route, role, viewport/browser, fictional record IDs, exact steps, expected/actual result, sanitized request/response, and screenshot. Do not report session cookies, CSRF tokens, credentials, or real records.
8. When finished, stop only the verified disposable servers through their owning terminals. Check that no process still uses the approved SQLite file. Confirm the folder resolves exactly to `C:\Users\ibasc\AppData\Local\Temp\educatrak-phase5a-browser` and contains only the named SQLite/log files; manually remove those five files and the now-empty folder using File Explorer or a PowerShell command approved in the owner's environment. Remove only a newly recreated `backend/.env.phase5a`. Leave the original `.env` files, existing MySQL, and pre-existing `sf_proc_00.*` files untouched. Verify the paths are absent and record the cleanup result.

The audit may proceed with gathering owner decisions for archive lifecycle, notification delivery and reporting, and separate backup MySQL evidence. These gates remain open and are independent of the three browser acceptance checks.

## Phase 5C archive/restore policy reconciliation — Thursday, November 26, 2026 — 17:16:55 +08:00

The read-only source review is recorded in [the Phase 5C decision proposal](../06-Decisions/Per-Role-Archive-Restore-Policy-Proposal.md). **No archive/restore feature, migration, API route, permission, or financial rule was changed.** ADM-05, ADM-07, and ADM-08 remain **Blocked by owner policy and backend persistence**; source inspection and the proposal do not count as runtime verification or completion.

| Issue | Verified current state | Proposed minimum path; still requires approval |
| --- | --- | --- |
| ADM-05 — school years and original term-removal question | `school_years` has no archive marker; settings GET returns all years; only create/edit/make-current routes exist. Current-year switch is reasoned/audited. Billing accounts lock year/term dates; FKs preserve financial references. | Add a distinct, additive year archive state, Administrator-only transitions and filtered settings views. Preserve all linked years/terms/financial history and current-year/date-lock rules. Decide archived-year corrections, historical selectors, and term policy first. |
| ADM-07 — **original audit: section Actions; Phase 5C continuation: term lifecycle** | Original issue requests section Edit/Archive controls; current UI has only Edit. Terms have no archive state; year/term/exam relations use RESTRICT and the term route supports create/edit only. The continuation explicitly requests term analysis under ADM-07. | Keep original ID mapping in the 33-issue audit. Treat independent term archive as an ADM-05 dependency unless the owner explicitly remaps it. Recommended term option: keep children attached to the archived year, with no cascade or independent term archive. Section action UI awaits approved section state/API. |
| ADM-08 — archived sections | `sections.active` exists, but no archive timestamp or distinct archive/restore endpoint exists. Settings returns inactive rows, student options hide them, while direct student create/update checks section grade membership without checking active state. Existing student FK references and read labels remain. | Decide whether inactive means archived; recommended distinct archive state to avoid reclassifying current inactive sections. Keep student links, reserve names, guard direct new assignments, and add an Archived view/Restore only after backend contract approval. |

The proposal compares year, term, and section options; identifies required owner decisions, migrations, routes, audit events, report compatibility, frontend dependencies, acceptance criteria, and phased implementation. Existing `SchoolStructureSettingsTest.php` and `liveSchoolStructure.test.tsx` cover create/edit/date locks/role access, but have **no archive/restore test**. No new test suite or browser action ran in Phase 5C. The Phase 5B temporary SQLite cleanup and ADM-02/03/ACC-10 manual browser checks remain separately open; unknown services on ports 8000/5173 were not used.

### Phase 5C owner response and final policy matrix — Thursday, November 26, 2026 — 17:32:31 +08:00

The owner answered all seven lifecycle questions and two precise report-scope follow-ups. The complete, current matrix is in [Phase-5C-Archive-Restore-Policy-Proposal.md](Phase-5C-Archive-Restore-Policy-Proposal.md); the older proposal in `06-Decisions/` now contains the owner-response addendum. The earlier “policy undecided” wording in this audit is historical. **Policy is reconciled, but ADM-05/ADM-07/ADM-08 are still open and unverified because no archive persistence or controls exist.**

| Issue | Approved direction | Current status / next gate |
| --- | --- | --- |
| ADM-05 | Archive only non-current years with the same IDs and all financial/term history intact; label-only archived correction; same-ID, non-current restore; current-year/date-lock/audit rules remain. Ordinary report rows **and collection totals** exclude archived-year records until restoration. Accounting inspects them through an explicit Archived scope in existing account/report pages. | **Policy approved; implementation and verification pending.** Review additive year state, guarded API transitions and report-scope contract in a separate authorized phase. No financial row rewrite. |
| ADM-07 | Original audit: section Edit/Archive Actions. Phase 5C term question: terms/exams stay attached to their year; no independent term archive/restore or cascade. | **Policy approved; implementation and verification pending.** Keep original issue ID mapping; add section action only with durable backend behavior. Parent-archived child-write guard needs implementation review. |
| ADM-08 | Section archive is distinct from inactive; preserve section ID, grade, prior active value, existing student links and names; reject new archived-section assignments; allow audited rename and same-ID restore; show Archived view within the selected grade. | **Policy approved; implementation and verification pending.** Review additive section state, direct student-write guard, API and UI contracts in separate phases. |

The approved exclusion of archived-year payments from ordinary dated totals means a previously viewed report can display a different **scope-based** total after archive or restore. Stored payments, account balances, receipts and audit rows must remain unchanged; ordinary and Archived report/export views must disclose their scope and be tested with known fictional amounts. The latest proposal records the exact risks, dependencies and acceptance cases. No application code, migration, database operation, browser write or new test run occurred in this policy-reconciliation continuation. Phase 5B browser/cleanup gaps and unrelated audit items remain unchanged.

### Phase 5C implementation-readiness approval check — Thursday, November 26, 2026 — 17:45:41 +08:00

The two disputed policies have **direct owner-message evidence**, independent of agent-authored proposals: the owner answered `5. yes` to the distinct section-archive-state question, then explicitly selected “Exclude archived-year payments from ordinary collection totals until restore” and “Use an explicit Archived scope in existing account/report pages.” This is approval of the *scoped report presentation and section-state policy*, not authorization to change code or execute a migration. `06-Decisions/Per-Role-Archive-Restore-Policy-Proposal.md` and the formal Phase 5C report now state that provenance. The SRS v3 prohibition on altering past collection totals in the **opening-balance posting** workflow remains unchanged. Stored payments, receipts, account balances, audit evidence and close-out snapshots must not be altered by archive/restore; the approved ordinary view may show a different query-scope total while the Archived view retains the excluded transactions.

Separate handoffs are prepared at `07-AI-Agents/Per-Role-Audit/Phase-5C-Backend-Database-Implementation-Plan.md` and `07-AI-Agents/Per-Role-Audit/Phase-5C-Frontend-Implementation-Plan.md`. The backend plan proposes additive year/section state, guarded and audited transitions, preserved terms/student links, explicit report scopes, fictional-data regression proof and separate disposable/real migration gates. The frontend plan waits for that verified API, then integrates School Settings and existing account/report views without new role capabilities. **ADM-05/07/08 remain open and unverified**; no archive code, migration, database write or browser test ran in this readiness check. Implementation and deployment each need separate approval after plan review.

### Phase 5C-B backend implementation and superseding owner decision — November 26, 2026

**Authoritative correction:** The owner's Phase 5C-B execution request reversed the earlier report-scope decision above. Archiving a school year must leave historical collection totals **and payment rows unchanged** for the same dates, filters and permissions. The older report-exclusion paragraphs in this audit, policy proposal and planning handoffs are decision history only. No archived-year filter was added to financial report controllers. The owner also clarified that both active and inactive sections can be archived, restoring their former `active` value, and any currently assigned student must be reassigned before section archive.

| Issue | Backend outcome and evidence | Remaining status |
| --- | --- | --- |
| ADM-05 | Added nullable indexed `school_years.archived_at`, same-ID non-current archive/restore routes, current-year/repeat/make-current guards, audited transitions, `view=all|active|archived`, label-only archived correction and retained billing date lock. Terms/exams and billing records stay linked. | **Backend implemented and SQLite verified; issue open.** Owner MySQL migration, frontend integration and authenticated acceptance remain. |
| ADM-07 | Original audit's section Actions can now use the guarded section archive endpoint. Parent-archived term/exam writes return 409; terms/exams have no independent archive state, as approved. | **Backend dependency implemented; issue open.** Frontend action/confirmation integration and runtime acceptance remain. |
| ADM-08 | Added distinct nullable indexed `sections.archived_at`, same-ID archive/restore, `section_view=all|active|archived`, retained `active` flag/name uniqueness, assigned-student 409 guard, student option exclusion and direct assignment 422 guard. Existing section links remain readable. | **Backend implemented and SQLite verified; issue open.** Owner MySQL migration, frontend Archived view/Restore and authenticated acceptance remain. |

`SchoolStructureArchiveTest.php` passed on isolated `:memory:` SQLite with 6 tests and 105 assertions, including audit-failure rollback for both year and section archive. The full Laravel suite passed 233 tests total, 231 passed, 2 skipped, 2,161 assertions. Its fictional prior-year payment fixture contains valid 10,000 cents, pending-void 5,000 cents, and voided 3,000 cents: the Daily Collection total is **15,000 cents**, with all three detail rows, before archive, while archived, and after restore. Billing account, payment and receipt database rows and Outstanding report rows were identical across the cycle. No existing MySQL database was migrated or written. The exact API and deployment gate are in `07-AI-Agents/Per-Role-Audit/Phase-5C-B-Backend-Archive-Contract.md`. Phase 5B browser and temporary-file limitations remain unchanged.

### Phase 5C-M migration safety preflight — Thursday, November 26, 2026 — 19:38:09 +08:00

**ADM-05/07/08 remain open; migration status BLOCKED.** Read-only Laravel commands connected to local `127.0.0.1:3306` / `educatrak`, which is MariaDB 10.11.19 through the configured `mysql` driver. The archive migration and three older migrations remain pending. `school_years` and `sections` lack `archived_at`. An archive-only `--pretend` yielded four additive `ALTER TABLE` statements and left migration status and eight core table counts unchanged. No existing data or schema was modified.

The target currently has no configured backup destination, no successful backup history, and no verified restore copy. Its available MariaDB `mysqldump` rejects a MySQL-only flag that the current backup service would pass through the configured driver. The migration has no disposable MariaDB 10.11.19 rehearsal, and its column-only retry guard can skip a missing index after partial DDL failure. These are concrete approval blockers. The full target/schema/count evidence, four pending migrations, exact proposed SQL, backup/recovery requirements and proposed future command are in `10-Quality-Audits/Phase-5C-M-Migration-Preflight.md`. Do not run plain `artisan migrate` or the archive-only migration on this database until those gates and a separate named-target approval are complete.

### Phase 5C-F frontend archive and restore — Thursday, November 26, 2026 — 19:53:52 +08:00

ADM-05/07/08 School Settings frontend integration is implemented against the Phase 5C-B contract. /settings/school has separately filtered Active/Archived year and section views, keeps one selected grade across section view changes, and exposes confirmed archive/restore actions only when editable (Administrator). Current years cannot be archived from the UI. Archived year dates and child writes are unavailable while label correction remains; section archive is distinct from inactive, and archived sections allow rename but not active-status changes. A section with assigned students receives the backend's 409 reassignment message. Archive/restore uses the existing record ID; the frontend does not write students or financial data. Historical report totals and rows remain unchanged by the frontend.

Mock API verification: `liveSchoolStructure.test.tsx` passed 11 tests; full Vitest passed 300 tests across 44 files; `npm run build` passed. The existing MariaDB migration remains BLOCKED by Phase 5C-M. Authenticated browser verification against a confirmed isolated migrated environment was unavailable, so ADM-05/07/08 remain open for deployment and browser acceptance. The named `Phase-5C-Frontend-Implementation-Prompt.md` was not present in the worktree or supplied attachments; the current user request and Phase 5C-B contract supplied the implementation scope.

### Phase 5C-M2 migration safety remediation — Thursday, November 26, 2026 — 20:33:51 +08:00

The backup service now identifies the actual dump executable before choosing MySQL's GTID option, and the archive migration validates existing nullable timestamp columns and named indexes independently before adding missing schema. On a separately initialized MariaDB 10.11.19 instance, the archive-only migration passed clean and partial-column retry rehearsals while the other three pending migrations stayed pending. A fictional 61,712-byte application backup restored to a separate database with matching 40 tables, 20 migration records, core row counts, financial sums and checked foreign-key relationships. The valid plus pending-void collection fixture remained 15,000 cents; no historical report code changed. Focused PHP tests passed 20/192 assertions; full Laravel passed 236 with 2 skipped/2,195 assertions; Pint passed. See `Phase-5C-M2-Migration-Safety-Readiness.md` for commands, evidence and limits.

**ADM-05/07/08 and the existing-target migration remain BLOCKED.** No backup or migration ran on `educatrak`. The target still needs an owner-approved native MariaDB dump to a protected destination, a verified isolated restore, a disposition of the other three pending migrations, application ordering, and separate named-target approval. Authenticated UI acceptance remains pending. The disposable MariaDB process was stopped; automatic approval review rejected deleting its temporary data and dump folders and temporary client option file, so workspace-operator cleanup is recorded in the M2 report and issue tracker.

### Phase 5C-D final read-only migration gate — Friday, November 27, 2026 — 04:58:09 +08:00

The owner has limited Phase 5C deployment to the archive-state migration and explicitly deferred the other three pending files. Approval A produced a protected native backup, and Approval B proved its isolated restore; the real-data restore copy remains offline and protected pending separate cleanup approval. Fresh read-only checks identified the effective Laravel and live MariaDB target as `127.0.0.1:3306/educatrak` on MariaDB 10.11.19, with 39 tables, 16 applied migrations, and no archive columns or indexes. The named archive file remains pending. Source inspection and Laravel's path-selection code show no dependency on the deferred Ledger Import, backup-attempt, or canonical-grade migrations, and the proposed `--path` resolves to exactly one pending file.

The backup SQL contains 108 audit entries; the source retains those IDs and has eight newer `auth.login` entries after the backup. All other 38 table counts match the dump, and the latest account/payment/receipt update timestamps predate the backup. The count difference is consistent with later audited sign-ins, with no observed financial inconsistency. A current aggregate/payment/receipt/count fingerprint baseline is recorded in `Phase-5C-M3-Backup-and-Deployment-Approval.md` for execution-window and post-migration comparison. This evidence does not prove byte-for-byte equality of every original row. The original backup predates the eight sign-in audit events, which need reconciliation under any separately authorized recovery.

**Deployment status: approval pending.** No migration, schema change, or existing-record write ran in this gate. Apache and application processes were active, so the owner-maintained write/DDL pause and a fresh connection/backup/baseline check are prerequisites to executing the exact path-limited command in the Phase 5C-M3 report. Only nullable year/section archive timestamps and their named indexes are expected. After separate approval and execution, verify the ledger, columns/indexes, old counts, historical collection and payment fingerprints, relationships, and focused backend tests. Then run authenticated browser acceptance for school-year and section archive/restore, current-year and assigned-student conflicts, inactive-section restoration, Administrator/Accounting permissions, and preserved historical totals. **ADM-05, ADM-07, and ADM-08 remain open until end-to-end acceptance passes.**

### Phase 5C-D approved archive-state deployment — Friday, November 27, 2026 — 05:10:21 +08:00

The owner separately approved the single archive migration and confirmed the write/DDL maintenance pause. Final checks identified the same `127.0.0.1:3306/educatrak` MariaDB 10.11.19 source, 16 applied migrations, no archive columns/indexes, matching protected backup checksum, prior isolated restore proof, stable financial fingerprints and no other database session. The exact path-limited command ran once and exited 0. `school_years` and `sections` now each have a nullable `archived_at` timestamp and their named nonunique index; all old markers remain null. The migration ledger has 17 entries, with only the archive file added in batch 2; the Ledger Import, backup-attempt and canonical-grade migrations remain pending.

The eight original academic/financial table counts and ID sets remained intact; all 46 foreign-key checks had zero orphan rows. Billing-account aggregates, historical collection-by-date totals under the existing `valid` plus `void_pending` rule, payment rows and receipt links matched the immediately preceding baseline. The original protected backup checksum remained unchanged. The focused isolated backend suite passed 22 tests / 297 assertions, and the full suite passed 236 tests with 2 skipped / 2,195 assertions. Detailed before/after evidence is in `Phase-5C-M3-Backup-and-Deployment-Approval.md`.

**ADM-05/07/08 remain open.** No authenticated browser acceptance or real academic archive/restore was performed. `Phase-5C-V-Browser-Acceptance-Checklist.md` defines the remaining fictional-data browser checks for year and section lifecycle, current-year and assigned-student 409 responses, inactive-section restoration, Administrator and Accounting permissions, and unchanged historical totals without financial-record edits. The retained real-data restore copy stays protected pending separate owner cleanup approval.

### Phase 5C-V automated acceptance and browser gate — Friday, November 27, 2026 — 05:18:06 +08:00

No authorized isolated fictional-data browser environment was running: the M2 disposable directories were absent, port 34091 was closed, and the frontend/backend dev listeners on 5173/8000 were absent. The protected real-data restore copy on 34092 stayed offline. A local browser alone cannot establish an authenticated frontend-to-backend archive test. No database was initialized, dependency installed, server started or real-record archive action attempted. Responsive and keyboard browser checks were therefore unavailable.

| Audit ID | Current evidence | Status |
| --- | --- | --- |
| ADM-05 | Frontend mock tests passed Active/Archived year switching, confirmation and current-year UI restriction. Isolated backend tests passed same-ID archive/restore, current-year 409, retained terms/exams, audit and permissions, date locks and unchanged historical collection rows/totals. | **Implemented; authenticated browser runtime unverified. Keep open.** Refresh persistence, actual browser flow and responsive/keyboard behavior still need the fictional-data environment. |
| ADM-07 | Frontend mock tests passed one-grade navigation, section actions/confirmation and assigned-student 409 display. Backend tests passed conflict, no reassignment, audit evidence/rollback and role denial. | **Implemented; authenticated browser runtime unverified. Keep open.** Actual end-to-end action/conflict and keyboard/responsive evidence remain. |
| ADM-08 | Frontend mock tests passed separate Archived sections and inactive-status display. Backend tests passed same-ID inactive restoration and exclusion of archived sections from new student assignments. | **Implemented; authenticated browser runtime unverified. Keep open.** Refresh-persistent Archived view, option filtering and Accounting read-only browser checks remain. |

Current focused frontend Vitest passed 14 tests; the full frontend suite passed 300 tests across 44 files; production build passed. Current focused isolated backend PHPUnit passed 31 tests / 425 assertions. The post-deployment full backend suite from Phase 5C-D passed 236 tests with 2 skipped / 2,195 assertions and was not rerun here. A read-only check of the original MariaDB development database found one applied archive migration, three deferred migrations pending, zero real archived years/sections, and account/collection/payment/receipt fingerprints equal to the protected Phase 5C-D post-deployment baseline. No financial record or rule was changed in this acceptance pass. Detailed evidence, remaining manual steps and the concise critical Phase 5D handoff are in `Phase-5C-V-Browser-Acceptance-Checklist.md`.

**Phase 5C closeout remains pending browser acceptance.** No newly confirmed archive defect was found by the available tests; no issue ID is marked completed and verified. Phase 5D priority is SA-03/ADM-09 backup SQLSTATE and pending metadata migration, followed by CSH-07 delivery policy/configuration, ACC-09 approved reporting cases, and ADM-02/03/ACC-10 browser evidence. This handoff authorizes no Phase 5D code or migration.

### Phase 5D coordinated remediation evidence — Friday, November 27, 2026 — 05:34:01 +08:00

The effective development connection remains `127.0.0.1:3306/educatrak` on XAMPP MariaDB 10.11.19 with 17 applied migrations. The live `backup_records` table has only `id`, `result`, `size_bytes`, `error`, `completed_at` and timestamps; the attempt-metadata migration is pending. `GET /api/backups` selects missing `trigger`, `checksum_sha256` and `started_at`, explaining the confirmed `SQLSTATE[42S22]` path. The pending migration adds these three fields plus nullable `requested_by` and `file_name` and a requester foreign key, preserving old history rows. It depends on the existing `backup_records` and `users` tables, not the deferred Ledger Import or grade migrations. The current backup executor remains unavailable because no protected application destination or full dump-tool path is configured; its migration alone cannot prove a working manual backup. The installed `mariadb-dump.exe` is 10.11.19 and advertises the required native options. The protected original backup remains 94,494 bytes with its approved SHA-256, and the prior isolated real-data restore proof remains valid; neither artifact was changed. No isolated *fictional* MariaDB environment is currently authorized or running, so the metadata migration has not been rehearsed there or applied to the existing database.

The current mail transport is `log`, queue transport is `database`, and reminder delivery is disabled. An accepted email attempt remains `queued` until delivery confirmation; a provider rejection becomes `failed`, and missing email is `not_sent`. Cashier has the retry capability, Accounting has read-only log access, and the backend keeps reminder sending/retry gated. Three new isolated tests prove the accepted, rejected and missing-email paths do not change the payment or account balance. No real message or production provider was used. Daily Collection still sums `valid` and `void_pending` payments and excludes `voided`; a new fictional test independently expects 15,000 centavos from 10,000 valid + 5,000 pending, with 3,000 voided excluded, and confirms the same result after the year is archived. The live account, historical collection, ordered payment and receipt-link SHA-256 fingerprints still match the Phase 5C-D protected baseline. Monthly Financial's fee-category attribution and billed-versus-collected definitions remain without an approved implementable contract; the live report hub correctly omits the mock-only monthly page.

| ID | Confirmed finding / change | Automated proof | Browser/runtime and blocker | Status |
| --- | --- | --- | --- | --- |
| SA-03 | Missing live backup metadata columns; existing additive migration is the required schema fix. No endpoint or database change. | `BackupReadTest` passed within focused and full backend suites; role and MariaDB-option cases included. | Live Backups page and fictional MariaDB upgrade rehearsal pending; named migration approval required. | **BLOCKED** |
| ADM-09 | Same missing-column cause; Administrator-only run, Super Admin read-only access confirmed by route middleware and tests. | `BackupReadTest` passed; current executor is safely unavailable. | Same migration and authenticated browser gates; executor configuration/real backup need separate authorization. | **BLOCKED** |
| CSH-07 | Delivery remains policy/configuration gated; added three payment-preservation email tests. | New tests passed; `FollowUpTest`, `NotificationLogReadTest` and full backend suite passed. | No production email or approved nonproduction provider session; real delivery unverified. | **BLOCKED** |
| ACC-09 | Daily rule and archive preservation verified; added one independent 15,000-centavo regression. No calculation changed. | `DailyReportTest`, archive tests and full backend suite passed. | Monthly/KPI attribution contract needs owner/finance approval; live report browser check unavailable. | **BLOCKED** |
| ADM-02 | Existing user-table responsive/action behavior awaits browser observation; no code change. | Existing frontend full suite passed. | Fictional authenticated browser at desktop and narrow widths unavailable. | **UNVERIFIED** |
| ADM-03 | Existing date persistence/lock API evidence retained; no code change. | School settings frontend/backend tests passed in the focused/full suites. | Actual calendar input, network payload and refresh check unavailable. | **UNVERIFIED** |
| ACC-10 | Existing outstanding export/print path retained; no code change. | Outstanding frontend/backend tests passed in focused/full suites. | Fictional 51+ row browser print preview and page-break comparison unavailable. | **UNVERIFIED** |
| ADM-05 | Implemented year lifecycle retained; no new code change. | Archive/backend and school-settings/frontend tests passed. | Authenticated same-ID refresh, permissions, history and responsive/keyboard acceptance unavailable. | **UNVERIFIED** |
| ADM-07 | Implemented section actions/conflict retained; no new code change. | Archive/backend and school-settings/frontend tests passed. | Authenticated 409 presentation, one-grade navigation and responsive/keyboard acceptance unavailable. | **UNVERIFIED** |
| ADM-08 | Implemented archived/inactive distinction retained; no new code change. | Archive/backend and school-settings/frontend tests passed. | Authenticated inactive restoration, option exclusion and read-only role acceptance unavailable. | **UNVERIFIED** |

**Validation:** Focused backend suite passed 34 tests/345 assertions before new tests; the four new focused tests passed 4/28 assertions. Final full backend suite passed 240 tests, 2 skipped, 2,223 assertions on in-memory SQLite. Focused frontend suite passed 23 tests; final full frontend suite passed 300 tests across 44 files. `npm run build` passed. Pint passed. `npm run verify:production-assets` failed because the MockDB-first bundle includes known fictional fixtures, matching the pre-existing open issue; even `VITE_DATA_SOURCE=live` currently retains fixture imports. No authenticated browser test was performed: port 34093 is unused, no fictional MariaDB instance exists, and ports 5173/8000 are not listening. The existing protected real-data restore copy was not used for mutations.

**Named backup migration approval package, prepared but not executed:** Rehearse an upgrade of a fictional legacy `backup_records` row on a separately authorized disposable MariaDB 10.11.19 instance, check nullable columns/FK and old-row preservation, then reverify live source, protected backup checksum/ACL, migration ledger, table counts, financial fingerprints and maintenance pause. Only after that evidence and separate explicit owner approval, run from `backend/`:

```powershell
& 'C:\Users\ibasc\AppData\Local\Microsoft\WinGet\Packages\PHP.PHP.8.4_Microsoft.Winget.Source_8wekyb3d8bbwe\php.exe' artisan migrate --database=mysql --path=database/migrations/2026_11_23_214959_add_attempt_details_to_backup_records_table.php --force --no-interaction
```

The `--path` selects only the backup metadata file; Ledger Import and canonical-grade files remain pending. Stop on any partial DDL or mismatch; do not automatically retry, roll back, reset or restore. After an approved deployment, verify exact columns/FK, old backup rows and unrelated counts/financial hashes, one new ledger entry only, `/api/backups` under Administrator and Super Admin, 403 on Super Admin POST, configuration/error/history states, and an authorized isolated real backup/restore exercise before marking SA-03/ADM-09 verified. For the six remaining browser IDs, use one authenticated fictional-data session following the Phase 5C-V checklist plus Administrator user-table widths 1440/1366/768/390, school-year date save/refresh, and a 51+ row Outstanding print/export comparison. Phase 5D remains open.

### Phase 5D backup metadata MariaDB rehearsal — Friday, November 27, 2026 — 06:16:41 +08:00

Under the owner's explicit approval for one disposable fictional instance, initialized MariaDB 10.11.19 at `127.0.0.1:34093/educatrak_5d_fictional` with a new data directory under `%LOCALAPPDATA%\Temp\educatrak-phase5d-rehearsal\data`. Before each write, verified both the server's `@@port`/`@@datadir` and Laravel's effective host, port and database. The instance bound only to `127.0.0.1`; no existing data directory, database account, credential file, application configuration, or real-data restore copy was used. The database uses `utf8mb4_unicode_ci`.

Applied exactly the 17 migration files already recorded on the development source, selecting each file by `--path`; the unrelated Ledger Import, backup metadata and canonical-grade files were excluded from this baseline. Added two obviously fictional rows to the legacy seven-column `backup_records` table. Their ordered old-field SHA-256 was `268405a2ad8bb189c8cddf2d61aabb200bbb2842057ff8220c4d8ccf54e0d825` before the target migration. The approved rehearsal command selected only `2026_11_23_214959_add_attempt_details_to_backup_records_table.php` and completed with exit status 0 in 50.90 ms. The migration ledger increased from 17 to 18 entries, with this file recorded once; Ledger Import and grade backfill remained pending.

MariaDB inspection confirmed nullable `trigger VARCHAR(20)`, `requested_by BIGINT`, `started_at TIMESTAMP`, `file_name VARCHAR(255)` and `checksum_sha256 CHAR(64)`. The requester foreign key references `users` with `ON DELETE SET NULL`. Both legacy rows retained the same ordered old-field hash, and every added field on those rows is null. Directly invoking the existing Backups controller against this isolated MariaDB returned HTTP 200 with both history rows and null legacy metadata; the executor correctly reported unavailable because no real destination/tool configuration was supplied. This proves the missing-column query works after the schema change on the installed MariaDB version. It is not an authenticated browser or live-target result. Existing isolated SQLite tests cover Administrator GET/POST and Super Admin GET/POST role separation and fake MariaDB dump-option behavior.

Stopped the isolated server gracefully. Port 34093 and its process are closed; original port 3306 stayed running, while the protected real-data restore port 34092 stayed closed. The fictional test directory remains for review; its root and 287 data entries were reset to inherited operator/SYSTEM-only ACLs, with no reparse points or temporary credential file. No cleanup/deletion was performed.

Fresh read-only source checks still find `127.0.0.1:3306/educatrak` on MariaDB 10.11.19 with 17 ledger entries, no `backup_records.trigger`, and the metadata migration pending. Billing-account aggregate, historical `valid` plus `void_pending` collections, ordered payment rows and receipt-link SHA-256 values match the protected Phase 5C-D baseline. The original protected 94,494-byte backup checksum also matches. The only SQL file found under the approved backup root is this **pre-archive-migration** snapshot; there is no verified current-state recovery copy. Therefore, the live backup metadata migration is **not yet ready for execution**: first obtain separate authorization for a new protected native backup of the current source, verify its checksum and an isolated restore, then approve the exact path-limited live migration under a fresh write/DDL maintenance pause. Do not treat this fictional rehearsal as authorization for any real-data operation. A failed live migration may leave partial MariaDB DDL; stop and inspect rather than automatically retry or roll back.

Proposed new recovery artifacts, currently absent: `D:\EducatraKBackups\database\phase-5d\educatrak-pre-backup-metadata-5d.sql` and a separate, later-approved restore instance at `D:\EducatraKRestore\phase-5d-backup-metadata-instance` on localhost port 34094, database `educatrak_5d_backup_metadata_restore`. The D: destination has ample free space and its parent ACL currently limits access to the operator and SYSTEM; reverify BitLocker, ACLs, dump-account privileges, source identity, maintenance pause and available capacity immediately before any authorized backup. Approval for the new backup, for its isolated real-data restore, and for the live named migration are separate operations. SA-03 and ADM-09 remain **BLOCKED** until the live query and authenticated browser workflow pass.

### Phase 5D protected current-state backup attempt — Friday, November 27, 2026 — 07:25:27 +08:00

The owner explicitly authorized one native backup of the verified XAMPP MariaDB 10.11.19 source at 127.0.0.1:3306/educatrak and confirmed the write/DDL maintenance pause. Laravel's effective target, the source data directory C:\xampp\mysql\data\, 39 InnoDB tables, 17 applied migrations, the pending backup metadata migration, no other database sessions, dump privileges/options, free D: capacity, and destination absence were checked before the one dump attempt. The owner supplied elevated evidence that D: BitLocker is 100% encrypted with protection on. The approved D: directory and temporary credentials file were restricted to the operator and SYSTEM before the dump.

The single mariadb-dump attempt produced D:\EducatraKBackups\database\phase-5d\educatrak-pre-backup-metadata-5d.sql (116,208 bytes). Its tail contains the MariaDB SQL completion marker, no dump process remains, and its SHA-256 is 5A8E3E68FEB94FF521540C8E3EABB39BF7E504BE7FD7A9DA7B77A169F691BAC0. The SQL file has a protected ACL with exactly operator and SYSTEM access. The command's exit status was in an output lost during context compaction, so exit code 0 is **not independently documented**. Do not rerun the approved one-time dump without renewed authorization. Automatic approval review rejected deletion of the temporary source-client.cnf; Clear-Content succeeded, and the retained protected file is now zero bytes. The operator should remove that empty file through local controls after checking the exact path.

Read-only post-attempt checks still identified the same server, data directory and database; 39 table counts and the billing-account aggregate SHA-256 matched the immediately pre-dump baselines (b530d0c528dc8dd66efd870907d059d20733b8ce4761d61db80bec001b6268c5 and 3d44e1f410618f32215914110254c90a3e12621255d4513ecaf1d004519ac084). The complete 17-entry migration-ledger SHA-256 matched e2303960de366a7958d27837cf01d7f27eaa305ed4c3660c0f980222761895cb; the metadata migration and its backup_records.trigger column remain absent. The payment and receipt counts are 3 each, with no other database sessions. The pre-dump gate had also matched historical collection, ordered payment and receipt fingerprints to the fresh baseline after owner-confirmed audited activity; the same row-level fingerprints were not reconstructed post-dump. The previous 94,494-byte protected prearchive backup retains SHA-256 810C6EEB391CB8F6D4F0DC1D0D8A9E559AB45A880A5D18BB5045DC8E35E3E89E. The backup command made no source write or schema change.

**Next gate:** Approval B for an isolated restore is separate and has not been granted. Proposed target remains D:\EducatraKRestore\phase-5d-backup-metadata-instance, localhost port 34094, database educatrak_5d_backup_metadata_restore. Verify this SQL copy by restoring it only after explicit approval, matching all 39 table counts, 17 ledger records, financial fingerprints, and foreign-key integrity. Do not use or mutate the retained Phase 5C-M3 real-data restore directory. Live backup metadata migration and authenticated acceptance remain unapproved; SA-03/ADM-09 stay open.
### Phase 5D Approval B isolated backup restore — Friday, November 27, 2026 — 07:39:37 +08:00

**Verdict: PASSED.** Under the owner's separate Approval B, the 116,208-byte current-state backup at `D:\EducatraKBackups\database\phase-5d\educatrak-pre-backup-metadata-5d.sql` matched approved SHA-256 `5A8E3E68FEB94FF521540C8E3EABB39BF7E504BE7FD7A9DA7B77A169F691BAC0` before and after the one import. The original dump exit code remains unavailable; recoverability is supported by this isolated import and full comparison, not by a claimed dump exit code. The SQL had no source `CREATE DATABASE`, `USE educatrak`, or `DROP DATABASE` directive.

Created a new, initially empty and operator/SYSTEM-protected MariaDB 10.11.19 data directory at `D:\EducatraKRestore\phase-5d-backup-metadata-instance`. Removed an installer-added unexpected `S-1-5-32` ACL entry from all 206 initial entries before import. Secured local administrative access through a pipe-only startup, created only `educatrak_5d_backup_metadata_restore` with `utf8mb4_unicode_ci`, then started the instance on `127.0.0.1:34094` only. Before import, verified effective version, bind address, port, data directory, database name, and zero target tables. A dedicated operator-only temporary account imported the approved SQL exactly once through the MariaDB client; **exit 0, zero stdout bytes and zero stderr bytes**.

Read-only comparison of the restored database with the verified development source found the same 39 table names and all 39 counts; the source count hash also matched the protected pre-dump baseline. All 17 ordered migration records matched, with the baseline ledger hash unchanged. Billing-account aggregate totals and their baseline hash matched; historical collection-by-date, payment-status aggregates, all ordered payment rows, receipt rows, and billing-account rows matched source versus restore. Payment and receipt counts were 3 each on both. All **46 foreign keys had zero orphan rows**. The restored legacy `backup_records` table retained seven columns and zero rows; the backup metadata migration remains pending and its new fields absent. Both archive-state columns are present. No SQL import errors or inconsistencies were found. The original development database was queried read-only and received no restore or migration write.

During shutdown, a localhost TCP administrative account left without a password by the installer was detected and used to stop the isolated listener. The instance was restarted with TCP disabled; all four installer-created administrative host accounts were assigned protected credentials, and all four were verified to have nonempty authentication strings. It was shut down cleanly. Port 34094 is closed, its process is absent, and the retained directory has 288 entries, zero unexpected ACL rules, zero reparse points and a protected operator/SYSTEM-only root. Its `my.ini` has no password. The existing Phase 5C-M3 real-data restore copy was not touched. The original SQL backup checksum remains unchanged on the owner-verified BitLocker D: volume.

Automatic approval review rejected deletion of `D:\EducatraKRestore\phase-5d-client.cnf` and `D:\EducatraKRestore\phase-5d-backup-metadata-instance\root-client.cnf` as blocked by policy. Both protected files were cleared and verified **zero bytes**; the operator should remove these empty files through local controls. The earlier zero-byte `D:\EducatraKBackups\database\phase-5d\source-client.cnf` also remains for operator cleanup. Keep both real-data restore directories protected until separately authorized for cleanup.

**Deployment gate:** The backup metadata migration is ready for a **separate, exact-command approval**, subject to a renewed maintenance pause and immediate pre-execution checks of `127.0.0.1:3306/educatrak`, backup checksum, 17-entry ledger, pending target migration, schema, record counts and financial fingerprints. The only proposed live command is `php artisan migrate --database=mysql --path=database/migrations/2026_11_23_214959_add_attempt_details_to_backup_records_table.php --force --no-interaction` using the approved PHP 8.4 executable from `backend/`. Do not run a general migrate or apply Ledger Import or canonical-grade migrations. After separately approved deployment, verify the new columns/FK, legacy rows, table counts, financial totals, ledger and unrelated pending state; then perform authenticated browser and configured executor acceptance. SA-03/ADM-09 remain open until that end-to-end evidence passes.
### Phase 5D named backup metadata migration deployment — Friday, November 27, 2026 — 08:00:53 +08:00

**Deployment result: PASSED.** Under the owner's exact-command approval, the write/DDL maintenance pause was reconfirmed: port 8000 was closed, no Laravel PHP/Apache/queue/scheduler process was running, and the source database had no other sessions. Laravel's effective `mysql` connection and MariaDB independently identified the approved `127.0.0.1:3306/educatrak` XAMPP 10.11.19 instance with `C:\xampp\mysql\data\`. The approved 116,208-byte protected SQL backup retained SHA-256 `5A8E3E68FEB94FF521540C8E3EABB39BF7E504BE7FD7A9DA7B77A169F691BAC0`; the separately approved isolated restore had passed. The 17-entry migration ledger showed only the named backup metadata file and two unrelated files pending. The legacy `backup_records` table had its seven original columns, primary key and original `result` index, with zero records. The 39-table count, ledger, billing aggregate, historical collection, payment-row and receipt-row fingerprints matched the fresh predeployment baseline. An initial over-strict preflight assertion had incorrectly expected only the primary index; read-only inspection confirmed the original operations migration defines the existing `result` index, then the corrected full preflight passed. No command was run during that investigation.

Ran exactly from `backend/` using PHP 8.4: `artisan migrate --database=mysql --path=database/migrations/2026_11_23_214959_add_attempt_details_to_backup_records_table.php --force --no-interaction`. It exited **0**, reporting `DONE` in 54.23 ms. No general migration, rollback or retry occurred. The migration added nullable `trigger VARCHAR(20)`, `requested_by BIGINT UNSIGNED`, `started_at TIMESTAMP`, `file_name VARCHAR(255)`, and `checksum_sha256 CHAR(64)` to `backup_records`. The new `backup_records_requested_by_foreign` supporting index and foreign key reference `users.id` with `ON DELETE SET NULL`; the prior `result` index remains.

Postdeployment read-only verification found 18 migration rows with exactly one new target entry (batch 3); the other 17 ordered entries matched their prior hash. Ledger Import and canonical-grade backfill remain pending. All 39 tables remain; after normalizing only the expected `migrations` row-count increment from 18 back to 17, the complete table-count hash matches the predeployment hash. School years 2, sections 5, terms 2, exam periods 1, students 4, billing accounts 4, payments 3 and receipts 3 are unchanged. Existing backup history was empty and remains empty. Billing-account aggregate, historical `valid` plus `void_pending` collections, payment-status aggregate, ordered payment rows and ordered receipt rows retained their exact predeployment SHA-256 fingerprints. The protected SQL backup's checksum and size also remain unchanged. A first postcheck flagged the expected ledger count increase because it included `migrations` in the all-table hash; the normalized check established that this was the only count difference.

**Regression:** `BackupReadTest.php` passed 10/10 tests, 56 assertions; `PerRoleAuditDiagnosticTest.php` passed 4/4, 33 assertions; the full backend suite passed 240/242 tests with 2 skips and 2,233 assertions. `frontend/src/test/ledgerImport.test.tsx` passed 7/7, including Backups page role and executor-state cases. PHPUnit uses in-memory SQLite; it did not write to the existing MariaDB database. A direct read-only invocation of the live Backups controller returned a 200 JSON response, zero history rows, `manualBackupAvailable: false`, and the existing message “The backup destination is not configured, does not exist, or is not writable.” Automatic rotation remains off. No application-generated backup was requested or claimed.

**Runtime acceptance:** The owner reports that the resumed Backups page loads without SQL errors and that the manual backup action is unavailable. Port 8000 was later observed listening on a Laravel PHP server process and port 5173 was observed listening, but this agent has not independently verified that running web process's effective database connection or performed an authenticated browser session. Role-specific Super Admin/Administrator button and history acceptance remain pending owner confirmation. SA-03 and ADM-09 remain open until actual authenticated role behavior and a separately authorized/configured application-generated backup are verified. No backup executor, rotation, financial rule, role permission or unrelated migration was changed.
### Phase 5D Backups review dialog — Tuesday, December 01, 2026 — 11:28:36 +08:00

The owner confirmed that both Super Admin and Administrator saw the Backups page report manual backup unavailable because no usable destination was configured. The owner chose a review-before-run dialog over per-run destination entry, and explicitly approved showing the full configured server destination path to Administrator only. The destination remains controlled by server configuration; this UI does not set a path or approve an application-generated backup.

The Administrator's Backups header now opens a Radix review dialog before any `POST /api/backups`. When the executor is configured, the header says “Run backup now”; the dialog shows the destination path, manual availability, free space, configured daily time and automatic-deletion state, and requires a separate “Start manual backup” action. Cancellation and Escape send no request, and focus returns to the opening button. Pending and error states remain visible. When the executor is unavailable, the header says “Review backup setup”; the dialog shows the destination or “Not configured” and the server's unavailable reason, with no run control. Super Admin remains read-only with no review/run action.

`GET /api/backups` now adds `meta.destinationPath` only when the authenticated user has `backup.manage`; it contains the resolved folder path when it exists, the configured value if invalid/nonexistent, or `null` when unset. The property is omitted for Super Admin. `POST /api/backups` still takes no destination selection and retains its existing authorization, lock, error and audit behavior. The owner-specific path disclosure and unchanged server-controlled destination are recorded in `06-Decisions/2026-11-22-srs-v3-policy-confirmations.md`; the API contract and B40/A40 frontend ledger notes were updated.

**Validation:** Focused backend `BackupReadTest.php` passed 11/11 tests and 66 assertions, including Administrator path visibility, Super Admin omission, unset destination, and configured nonexistent path. Full backend passed 241/243 tests, 2 skipped, 2,243 assertions. Focused frontend Backups/Ledger tests passed 8/8; full frontend passed 308/308 across 45 files. Production build passed after removing an unused import; its existing large-chunk warning remains. Pint passed on the changed PHP files. The dialog test confirms no POST before confirmation, no POST after cancel or unavailable review, one POST after confirmation, Escape dismissal and focus return. No existing MariaDB record, backup configuration, protected SQL copy or financial rule was changed. A fresh authenticated browser inspection of the new dialog was unavailable; no screenshot or runtime backup success is claimed. SA-03 and ADM-09 remain open pending a configured destination, separately authorized application-generated backup and authenticated end-to-end acceptance.


### Phase 5D backup-location schema deployment Thursday, December 03, 2026 — 16:37:54 Asia/Manila

Following the user's explicit instruction, preflight confirmed the effective Laravel target 127.0.0.1:3306/educatrak on MariaDB 10.11.19. The target migration was the only one applied; two unrelated pending migrations were left pending. Before DDL, created a fresh 148,537-byte SQL snapshot at D:\EducatraKBackups\database\phase-5d\educatrak-pre-backup-location-migration-20261203.sql, SHA-256 daa79723720bf93231b08f1bdbf550f969c12ef1cc6f44acac52b029a430d09b, with ACL limited to SYSTEM and the current operator. BitLocker status could not be queried under current host permissions.

Migration 2026_12_03_090000_replace_backup_storage_schema completed in 139.58 ms. The database now has 41 tables and 19 applied migrations. The two new backup tables and expected verification fields, indexes and foreign keys are present; new tables and the existing backup-record table are empty. Unaffected table-count SHA-256 matched preflight and no orphan location results exist. The two unrelated migrations remain pending. The SQLSTATE is resolved at the database-schema level; authenticated UI reload by both roles remains to be confirmed. No application-generated ZIP backup, production scheduler or further migration was performed; the native pre-DDL SQL snapshot is retained.
