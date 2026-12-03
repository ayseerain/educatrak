# Modules and Features

> **SRS v3.0 policy reconciliation — November 22, 2026.** The dated project-owner confirmation in `06-Decisions/2026-11-22-srs-v3-policy-confirmations.md` supersedes conflicting active module text for the listed student, finance, and role rules. **Backup-specific requirements in that record are superseded by the owner-approved Live API replacement recorded in the final decision entry of that file and specified in `04-Development/Backup-and-Recovery.md`.** MockDB backup support remains deferred.

> **Student masterlist import — November 7, 2026.** Approved for the frontend MockDB workflow: Registrar-only `/student-import`, complete masterlist via CSV or XLSX, LRN matching, row-level blockers with warnings, valid rows may proceed, and no backend changes. The previous `/students/import` UI path redirects to the standalone page. See `06-Decisions/2026-11-07-student-masterlist-import.md` for approved field and status rules.

> **MockDB profile update — November 7, 2026.** In the frontend MockDB workflow, Registrar's `/students/:id` profile shows academic, personal, and guardian information without billing content. Personal fields are Registrar-only. Cashier and Accounting retain their existing financial profile behavior. Live API behavior is outside this change.

> **Approved operational reassignment — November 5, 2026.** Clearance and Exam Permit are retired from active delivery. The shared Students module is Registrar's student-record workspace and remains Cashier's billing-context workspace. Registrar has basic-record create/edit access and the same read-only student-page financial and guardian context as Cashier; Cashier has no student-mutation access; Accounting remains read-only for student records.

> Source-derived module requirements extracted from the canonical Project Specification. No new requirements are introduced here.

## 7. Module Summary

**Must** (build first) / **Should** / **Could** — if time is short, drop **Could** items first without asking. Do not start a **Should** item until every **Must** item passes its Definition of Done (Section 29).

| # | Module | Features | Priority |
|---|---|---|---|
| M0 | Dashboard & Navigation | Role-specific dashboard widgets; role-based sidebar; session timeout warning; access-denied page | Must |
| M1 | User Management | Login, logout, first-login password change, lockout message, session timeout, profile/change password, admin user CRUD and password reset, role assignment | Must |
| M2 | Students & Guardians | Searchable student list, student profile, add/edit student and guardian (name, grade, section, guardian name/email, relationship), email-valid indicator | Must |
| M3 | Billing Accounts | Create account wizard (student, fee schedule, plan, review), account detail (fees, schedule, payments, balance), discount/scholarship adjustments | Must |
| M4 | Payment Recording & Receipts | Record payment (fast path), server-side validation results, receipt preview/print, transaction history, payment detail, reprint (marked REPRINT) | Must |
| M5 | Void Control / Receipt Integrity | No delete; Cashier void request/status; Accounting approval queue; VOID marking; audit trail | Must |
| M6 | Email Notifications | Notification log (sent/queued/failed with reason), retry failed, per-guardian email status | Must |
| M7 | Reports | Daily collection, monthly financial, student statement of account, outstanding balances; print and export to Excel | Must |
| M8 | Audit & Backup | Audit log viewer with filters, backup status page, "Run backup now," last restore-test date | Must |
| M9 | Settings | Fees per grade level, payment plans, school year/terms, receipt settings, school info | Must |
| M11 | Installments & Follow-up | Schedule display, Current/Due soon/Overdue status, overdue follow-up list, cashier-approved reminder batches | Should |
| M12 | Ledger Import | Upload Excel, map columns, preview, validation report, confirm, result summary | Should |
| M13 | End-of-Day Close-out | Count cash, show variance, require reason, lock day, print report, accounting sign-off | Could |
| M14 | Shareable PDF Receipt | Download a receipt as PDF for guardians who prefer Messenger | Could |

---
---

## 8. M0 — Dashboard & Navigation (Must)

Each role gets a different dashboard; the sidebar shows only the items that role can use. Route: `/`.

### M0.1 Dashboard widgets

| Operation | What it does | Roles |
|---|---|---|
| View cashier dashboard | Big "Record payment" button; today's collected total and payment count; failed-email count; due-soon count; reminder to submit close-out | CSH |
| View accounting dashboard | Pending void approvals; overdue total; collection trend (one chart); unsigned close-outs | ACC |
| View admin dashboard | Last backup time and result; active user count | ADM |
| View auditor dashboard | Read-only oversight summary; link to Audit Review only | AUD |
| View registrar dashboard | Student search that opens the shared Students workspace | REG |
| Quick links | Jump to the most common task for the role | all |

### M0.2 Navigation and session

| Operation | What it does | Roles |
|---|---|---|
| Role-based sidebar | Only shows allowed modules | all |
| Session timeout warning | Warns 1 minute before expiry; "Stay signed in" | all |
| Access denied page | Plain message and a button back to the dashboard | all |

**Route:** `/profile` (My profile — change own password, see own role, last login) is also available to everyone signed in.

---
---

## 9. M1 — User Management (Must)

### M1.1 Authentication

| Operation | What it does | Roles |
|---|---|---|
| Log in | Username and password; generic error on failure; shows "Account locked, try again in N minutes" on lockout | all |
| Log out | Ends the session | all |
| Lockout handling | After repeated failed logins the account is locked for a time; the screen shows the wait time | all (system) |
| Forced first-login password change | After account creation or admin reset, the user must set a new password with live rule checks | all |
| Session timeout | Ends the session after inactivity; redirects to login | all (system) |

Routes: `/login`, `/first-login`.

### M1.2 My profile

| Operation | What it does | Roles |
|---|---|---|
| View my profile | Name, role, last login | all |
| Change my password | Requires the current password; live rule checks | all |
| Edit my name/username | **Not allowed** (admin only) | - |

### M1.3 User administration

| Operation | What it does | Roles |
|---|---|---|
| List and search users | Search by name or username; filter by role and active state; ADM cannot see the protected Super Admin account | SAD, ADM |
| Create user | Full name, username, role; system creates a temporary password shown **once**; SAD may create Administrator, ADM may create approved non-privileged roles | SAD, ADM |
| Edit user | Change full name and approved role; protected bootstrap account is immutable through the application | SAD, ADM |
| Deactivate / reactivate user | Blocks or restores login; keeps all history; protected bootstrap account cannot be changed through the application | SAD, ADM |
| Reset password | Generates a new temporary password shown once; forces change at next login; protected bootstrap account cannot be reset through the application | SAD, ADM |
| Delete user | **Not allowed.** Use Deactivate so audit history stays linked to the user | - |
| View role matrix | Read-only reference of Section 6 | SAD, ADM |

**Rules:** the initial Super Admin is created only by the trusted console bootstrap and is protected from application-based changes; no public Super Admin registration or later assignment is available. A regular Administrator cannot create/promote an account to Administrator or Super Admin. Accounting Officer assignment remains blocked pending MCA policy. An administrator cannot deactivate themselves or the last active Administrator.

Routes: `/admin/users` (`user.manage`), `/admin/roles` (`user.manage`).

---
---

## 10. M2 — Students & Guardians (Must)

Registrar (`REG`) can view the same financial balance and guardian-contact context as Cashier on the student list and profile, while retaining only Registrar's existing student-management actions.

### M2.1 Student records

| Operation | What it does | Roles |
|---|---|---|
| List and search students | Search by name or LRN; filter by grade, section, status | REG, CSH, ACC |
| View student profile | Student data with read-only balance and guardian context | REG, CSH, ACC |
| Add student | LRN, name, grade, section, guardian(s); rejects duplicate LRNs | REG |
| Edit student | Change name, grade, section, guardian links | REG |
| Set inactive / reactivate | Marks a student as no longer enrolled; keeps all billing history | REG |
| Delete student | **Not allowed.** Use Set inactive | - |
| Import student masterlist | Upload complete CSV/XLSX masterlist; match by LRN; block invalid rows with warnings while valid rows may proceed | REG |
| Jump to Create account / Record payment | Shortcuts on the profile | CSH |

### M2.2 Guardians

| Operation | What it does | Roles |
|---|---|---|
| View guardian details | Name, relationship, email, mobile, email status | REG, CSH, ACC |
| Add guardian to a student | Name, relationship, email (validated), mobile (optional) | CSH |
| Edit guardian | Fix email or contact details; resets email status to "unverified" | CSH |
| Unlink guardian from student | Removes the link only; the guardian record stays | CSH |
| Flag missing or bounced email | Automatic badge on the student and guardian | system |
| Delete guardian | **Not allowed** if they have notification history; unlink instead | - |

**Routes:** `/students` and `/students/:id` (`student.view`; Registrar, Cashier, and Accounting); `/students/new` and `/students/:id/edit` (`student.edit`; Registrar only); `/student-import` (`student.edit`; standalone Registrar page). The previous `/students/import` UI path redirects to `/student-import`. Registrar receives `student.financial.view` and `guardianContact.view` on student pages only; those capabilities do not grant account or payment actions.

---
---

## 11. M3 — Billing Accounts (Must)

An account = one student for one school year: fees, plan, installment schedule, adjustments, payments.

### M3.1 Account creation (wizard)

| Operation | What it does | Roles |
|---|---|---|
| Select student | Search and pick (or add a new student inline) | CSH |
| Load fee schedule | Fees for the student's grade level load automatically | CSH |
| Remove optional fee items | Only items marked optional can be unticked; required items are locked | CSH |
| Choose payment plan | Full, semestral, quarterly, monthly, etc. as configured | CSH |
| Preview installment schedule | Shows due dates and amounts before saving | CSH |
| Review and create | Confirm dialog; creates the account and schedule | CSH |
| Duplicate account guard | Blocks a second account for the same student and school year | CSH (system) |

### M3.2 Account viewing

| Operation | What it does | Roles |
|---|---|---|
| List and search accounts | Filter by school year, grade, status (Current, Due soon, Overdue, Paid) | CSH, ACC |
| View account detail | Total, paid, balance, status; fee items; schedule; payments; adjustments; activity | CSH, ACC |
| View installment schedule | Each row: due date, amount, paid, status | CSH, ACC |
| Edit account fees after creation | **Not allowed** except through adjustments | - |
| Delete account | **Not allowed** | - |

### M3.3 Adjustments (discounts, scholarships, corrections)

| Operation | What it does | Roles |
|---|---|---|
| Add adjustment | Type (discount, scholarship, correction), amount, required reason; recalculates balance and schedule | CSH |
| View adjustments | List with who added it and when | CSH, ACC |
| Reverse an adjustment | Adds an opposite **correction** entry with a reason | CSH |
| Edit / delete adjustment | **Not allowed** | - |

See Section 31 for the open question on whether large adjustments need Accounting Officer approval.

### M3.4 Status

| Operation | What it does | Roles |
|---|---|---|
| Auto-compute status | System sets Paid, Current, Due soon, or Overdue from the schedule | system |
| Show status badge | Icon plus text on lists and details | all with account access |

**Routes:** `/accounts` (`account.view`), `/accounts/new` (`account.create`, 4-step wizard matching M3.1), `/accounts/:id` (`account.view`; Actions: Record payment, Add adjustment (cashier)). See also Flow F2 in Section 23.

---
---

## 12. M4 — Payments & Receipts (Must)

### M4.1 Record payment

| Operation | What it does | Roles |
|---|---|---|
| Search student | Type name or number; Enter picks the first match | CSH |
| View balance and next due installment | Shown before entry | CSH |
| Enter amount | "Pay next installment" shortcut fills the amount | CSH |
| Choose method | Cash only | CSH |
| Enter reference number | Required for any method except Cash | CSH |
| Set payment date | Defaults to today; back-dating requires a reason; future dates blocked | CSH |
| Add note | Optional free text | CSH |
| Live validation | Blocks overpayment; hard-blocks duplicate reference; warns on same student and amount within 10 minutes (needs tick and reason) | CSH (system) |
| Confirm and save | Confirm dialog repeats student, amount, method, new balance; saves | CSH |
| Post-save actions | Receipt preview with Print and Done; toast about the email; returns to a fresh form | CSH |

### M4.2 Transaction history

| Operation | What it does | Roles |
|---|---|---|
| List and search payments | Filter by date range, cashier, method, status (valid, void pending, voided), student | ACC; CSH (own by default) |
| View payment detail | Amount, allocation across installments, receipt number, recorded by, email status, audit trail | CSH, ACC |
| View own void-request status | See only requests submitted by the signed-in Cashier | CSH |
| Export to Excel | Exports the current filtered list | ACC; CSH (own) |
| Edit payment | **Not allowed** | - |
| Delete payment | **Not allowed.** Use Void (M5) | - |

### M4.3 Receipts

| Operation | What it does | Roles |
|---|---|---|
| Generate receipt | Server assigns a sequential number automatically on save | system |
| View / print receipt | Print-styled half-page block; title and school header from settings | CSH, ACC |
| Reprint receipt | Logged, increments reprint count, prints with a "REPRINT" mark | CSH, ACC |
| Show VOID mark | Voided receipts print with "VOID" | system |
| Edit receipt number or content | **Not allowed** | - |

**Routes:** `/payments/new` (also `/payments/new?student=:id`, `payment.record` — see Flow F1, Section 23), `/payments` (`payment.view`), `/payments/:id` (`payment.view`; actions: Reprint, Request void), `/receipts/:id/print` (`payment.view`). Void decisions are available only in Accounting's `/voids` queue.

---
---

## 13. M5 — Void Control / Receipt Integrity (Must)

| Operation | What it does | Roles |
|---|---|---|
| Request void | Reason required (minimum 10 characters); payment shows "Void pending" | CSH |
| View pending void queue | List of requests with reason, amount, requester | ACC |
| Approve void | Payment becomes VOID, balance restored, audit entry written | ACC |
| Reject void | Requires a note; payment returns to valid | ACC |
| View void history | All requests with decision, who decided, and when | ACC; CSH sees own request status in M4.2 |
| Withdraw own void request | **Not in scope.** The cashier asks accounting to reject it | - |

**Rule:** a user cannot approve a void of a payment they recorded (Section 6.2, rule 3).

**Routes:** `/voids` (`payment.void.view`; Accounting approval queue and full history; approval actions require `payment.void.approve`). Cashier request status appears within `/payments` and is limited by the server to requests submitted by the signed-in Cashier. See also Flow F3, Section 23.

---
---

## 14. M6 — Email Notifications (Must)

### M6.1 Payment confirmation emails

| Operation | What it does | Roles |
|---|---|---|
| Queue confirmation email | Automatically after every confirmed payment: amount, balance, receipt number, date | system |
| Show email status on payment | Queued, Sent, Failed, or "No guardian email" | CSH, ACC |
| Keep payment if email fails | Payment is always saved; failure goes to the log | system |

### M6.2 Notification log

| Operation | What it does | Roles |
|---|---|---|
| List and filter | By status (Sent, Queued, Failed), date, student | CSH, ACC (combined follow-up workspace) |
| View entry | Recipient, type, attempts, failure reason | CSH, ACC (combined follow-up workspace) |
| Retry failed email | Cashier-only capability; unavailable until U04 delivery/retry API and policy are approved | CSH |
| Delete log entry | **Not allowed** | - |

### M6.3 Guardian email health

| Operation | What it does | Roles |
|---|---|---|
| See students with missing or bounced email | Filter on the student list and follow-up list | CSH, ACC |
| Fix email address | Through Edit guardian (M2.2) | CSH |

### M6.4 Reminder template

| Operation | What it does | Roles |
|---|---|---|
| View or edit template | Unavailable until U04 provider, message, and delivery policy are approved | - |



(Sending the reminders themselves is in M11.)

**Route:** `/followup?view=notifications` (`notification.view`; legacy `/notifications` redirects here for Cashier and Accounting). Retry remains unavailable under U04; the `notification.retry` capability belongs to Cashier only.

---
---

## 15. M7 — Reports (Must)

Every report supports **print** and **export to Excel** unless stated otherwise.

### M7.1 Daily collection

| Operation | What it does | Roles |
|---|---|---|
| Pick date and view | Totals by method and by cashier; list of payments; voids shown separately | ACC |
| Print / export | Print view and Excel file | ACC |

### M7.2 Monthly financial

| Operation | What it does | Roles |
|---|---|---|
| Pick month and view | Collections by fee category and grade level; total collected vs. billed | ACC |
| Print / export | Print view and Excel file | ACC |

### M7.3 Outstanding balances

| Operation | What it does | Roles |
|---|---|---|
| Filter and view | By grade, section, minimum balance, overdue only | ACC |
| Print / export | Print view and Excel file | ACC |

### M7.4 Student statement of account

| Operation | What it does | Roles |
|---|---|---|
| View statement | One student's fees, schedule, payments, balance | ACC |
| Print statement | Handed to a guardian who has no email | ACC |
| Export | Excel file | ACC |

**Routes:** `/reports` (report hub, `report.view`), `/reports/daily`, `/reports/monthly`, `/reports/outstanding`, `/reports/student/:id`. Reports belong to Accounting; Cashier does not receive a standalone report or statement page. Audit evidence is reviewed through the Auditor's single Audit Review workspace.

---
---

## 16. M8 — Audit & Backup (Must)

### M8.1 Audit log

| Operation | What it does | Roles |
|---|---|---|
| View finance/change audit | By user, action, date, entity; before/after change detail | SAD (governance oversight), AUD (single Audit Review workspace) |
| View authentication/account-administration security events | By user, action, and date | SAD, ADM (separate Security Events workspace) |
| Edit or delete entries | **Not allowed** | - |
| Write entries | Automatic on every data change and every login, void, reprint, permit print | system |

### M8.2 Backup and recovery

| Operation | What it does | Roles |
|---|---|---|
| View status and history | Latest result, time, size, verification, schedule, heartbeat, locations and destination results | SAD (read-only), ADM |
| Run and manually verify | Shared local database backup; verification records checklist review and user, not a restore | ADM |
| Manage locations and settings | Browse host-local folders, add/enable/disable locations; configure daily time and sign-out trigger | ADM |
| Automatic backup | Every-minute catch-up scheduler; sign-out action for all six roles | system |
| Restore and restore testing | Outside the application under deployment procedure | deployment operator |

**Routes:** `/admin/backup` (`backup.view`, Super Admin read-only and Administrator manage), `/settings/backup` (`backup.manage`, Administrator only). Local ZIP archives contain `educatrak.sql` and `manifest.json`; recognized EducatraK archives follow GFS retention. MockDB backup support is deferred. See `04-Development/Backup-and-Recovery.md`.

---
---

## 17. M9 — Settings (Must)

Access follows Project Specification Section 6.4: Administrator manages system settings; Accounting manages finance settings and reads required system configuration. Auditor uses Audit Review only. Cashier and Registrar have no settings workspace.

### M9.1 Fee schedules (per school year and grade level)

| Operation | What it does | Roles |
|---|---|---|
| View fee schedules | List by school year and grade level | ACC |
| Add fee item | Name, category (tuition, miscellaneous, other), amount, required or optional | ACC |
| Edit fee item | Changes apply to **new accounts only**; existing accounts keep their fees | ACC |
| Deactivate fee item | Hides it from new accounts; history kept | ACC |
| Delete fee item | **Not allowed** once used; deactivate instead | - |
| Copy schedule to next school year `NEW` (Could) | Duplicates a grade level's fees so they can be adjusted | ACC |

### M9.2 Payment plans

| Operation | What it does | Roles |
|---|---|---|
| View plans | Name, installments, down payment | ACC |
| Add plan | Name, down payment (amount or percent), installment labels and due dates or offsets | ACC |
| Edit plan | Applies to **new accounts only** | ACC |
| Preview schedule | Shows the schedule for a sample total | ACC |
| Deactivate plan | Hides from new accounts | ACC |
| Delete plan | **Not allowed** once used | - |

Editing a fee item or plan applying to new accounts only requires a **versioning rule on the backend** so existing accounts keep the terms they were created under.

### M9.4 School year, terms, and lists

| Operation | What it does | Roles |
|---|---|---|
| Create school year | Label; set as current | ADM |
| Add / edit terms and exam periods | Names and start dates | ADM |
| Manage grade levels and sections | Grade levels fixed (Kinder–Grade 12); add, rename, deactivate sections | ADM |
| Manage payment methods | Add, rename, deactivate | ADM |
| View lists | Read-only | ACC |

### M9.5 Receipt settings

| Operation | What it does | Roles |
|---|---|---|
| Edit school name and address | Shown on receipts and reports | ADM |
| Set receipt title | "Official Receipt" or "Acknowledgment Receipt" | ADM |
| Set paper size | Letter or A4 | ADM |
| View next receipt number | Read-only once the first receipt exists | ADM |

### M9.6 Email settings

| Operation | What it does | Roles |
|---|---|---|
| Edit sender name and address | Used for all outgoing email | ADM |
| Set daily send limit | Protects free email limits | ADM |
| Send test email | Checks the connection | ADM |

**Routes:** `/settings/fees`, `/settings/plans` (`settings.finance`), `/settings/school`, `/settings/receipt`, `/settings/email` (`settings.system`). Administrator has the system control-plane; Accounting owns finance settings and read-only system configuration. Auditor uses Audit Review only.

---
---

## 18. Retired module

Clearance lookup, clearance rules, exam permits, and their routes and permissions are not part of the current system. M10 is retired; later module identifiers are retained to preserve existing references. Historical clearance database structures are retained without active application workflows, as recorded in `06-Decisions/2026-11-05-student-record-role-reassignment.md`.

---
---

## 19. M11 — Installments & Follow-up (Should)

### M11.1 Schedule and status

| Operation | What it does | Roles |
|---|---|---|
| Show installment schedule | Inside account detail (M3.2) | CSH, ACC |
| Auto-apply payments to oldest installment | Spills into the next installment | system |
| Auto-mark Paid, Current, Due soon, Overdue | Due soon window default 7 days | system |

### M11.2 Overdue follow-up list

| Operation | What it does | Roles |
|---|---|---|
| View overdue and due-soon accounts | Student, guardian contact, amount overdue, days overdue, last reminder date | CSH, ACC |
| Filter and sort | By grade, section, days overdue, amount | CSH, ACC |

### M11.3 Reminder batches

| Operation | What it does | Roles |
|---|---|---|
| Select accounts | Checkbox selection | CSH, ACC |
| Review batch | Eligible email and explicitly opted-in SMS recipients, excluded-contact reasons, message preview, remaining daily recipient-message limit | CSH, ACC |
| Confirm and send | Manually queues reminders through configured providers; maximum 50 recipient messages per Manila calendar day | CSH, ACC |
| SMS eligibility | Requires a guardian's recorded explicit opt-in; changing the mobile number clears the opt-in until reconfirmed | CSH, ACC |
| Automatic sending with no approval | **Not allowed** | - |

**Route:** `/followup` (`followup.view`, send via `followup.send`). See also Flow F5, Section 23.

---
---

## 20. M12 — Ledger Import (Should)

Nothing is saved until the final confirm.

| Operation | What it does | Roles |
|---|---|---|
| Upload file | `.xlsx` or `.csv` | - (authority unresolved) |
| Map columns | Auto-suggests by header name; user can correct | - (authority unresolved) |
| Preview and validate | Row-level warnings and errors | - (authority unresolved) |
| Download error report | File listing problem rows | - (authority unresolved) |
| Continue with valid rows only | Skips rows with errors | - (authority unresolved) |
| Cancel import | Discards the upload; nothing saved | - (authority unresolved) |
| Commit import | Final confirm dialog; creates records | - (authority unresolved) |
| View result summary | Created, skipped, and a link to the error report | - (authority unresolved) |
| Undo a committed import | **Not in scope.** Corrections are made through normal edit and adjustment operations | - |

**Route:** `/import` (`import.run`). See also Flow F7, Section 23.

---
---

## 21. M13 — End-of-Day Close-out (Could)

| Operation | What it does | Roles |
|---|---|---|
| View system totals for today | By method, for the signed-in cashier | CSH |
| Enter counted cash | Amount counted in the drawer | CSH |
| See variance | Counted cash minus system cash total, live | CSH |
| Enter variance reason | Required when the variance is not zero | CSH |
| Submit close-out | Confirm dialog; locks the day for that cashier | CSH |
| Print summary | Print-styled close-out report | CSH, ACC |
| View history | List by date with variance and sign-off status | ACC; CSH (own) |
| Sign off | Accounting confirms the close-out | ACC |
| Reopen a locked day | **Not in scope** | - |

**Routes:** `/closeout` (`closeout.submit`), `/closeout/history` (`closeout.view`; ACC sees a "Sign off" button on each unsigned entry). See also Flow F6, Section 23.

---
---

## 22. M14 — Shareable PDF Receipt (Could)

| Operation | What it does | Roles |
|---|---|---|
| Download receipt as PDF | For guardians who prefer Messenger; carries the same number and VOID/REPRINT marks | CSH, ACC |
| Track downloads | Written to the audit log | system |

---
