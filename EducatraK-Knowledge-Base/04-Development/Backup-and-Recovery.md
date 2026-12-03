# Live API Backup and Recovery

## Scope and authority

This describes the approved EducatraK backup replacement for **Live API mode**. MockDB backup functionality is deferred; this implementation does not synchronize mock entities, fixtures, or schemas. The current approved requirements supersede older backup-specific text in the SRS v3 reconciliation and its implementation notes. See the supersession entry in `06-Decisions/2026-11-22-srs-v3-policy-confirmations.md`.

The application stores only database recovery copies on local host folders. It does not restore databases or prove that a restore succeeded. A manual verification record means an Administrator checked the archive and checklist; it is not a restore test.

## Roles

| Capability | Super Admin | Administrator | Other roles |
|---|---:|---:|---:|
| View backup status, history, and backup dashboard/sidebar indicators | Yes | Yes | No |
| Run or verify a backup | No | Yes | No |
| Browse host folders; add or enable/disable locations | No | Yes | No |
| Read or update backup settings | No | Yes | No |
| Automatic sign-out system trigger | Yes | Yes | Yes, all six roles |

`backup.view` remains separate from `backup.manage`. The backend enforces the capability on every route; frontend hiding is only a usability control.

## Persisted model

- `backup_records` keeps every attempt and its trigger (`manual`, `scheduled`, or `signout`), requester, result, start/completion time, archive size, file name, SHA-256, sanitized error, and latest manual verification (`verified_by`, `verified_at`). `completed_at` is nullable while a run is active. Existing records are retained.
- `backup_locations` stores an Administrator label, canonical local path, normalized path hash, enabled state, and creator. There is no seeded/default location, edit action, or delete action. A changed path is added as a new location; a previous one can be disabled. The last enabled location cannot be disabled.
- `backup_location_results` stores one result per run and location, including archive name, relative path, size, checksum, and sanitized failure. Foreign keys restrict deletion so historical results retain their destination relationship.
- `system_settings` persists `backup.daily_at` and `backup.sign_out_enabled` when changed. Defaults when absent are `16:00` and enabled. The scheduler heartbeat is stored in the configured application cache, not in backup history.

Migration `2026_12_03_090000_replace_backup_storage_schema` is additive for historical backup data and does not touch physical files. Rollback removes the new location tables and verification columns; if a run is still incomplete, rollback marks it failed before restoring the old non-null completion constraint.

## Archive and filesystem rules

1. The service dumps the configured application MySQL connection using a MySQL 8.4-compatible `mysqldump` executable. It refuses incompatible executables, verifies the completion marker, and never puts the database password in process arguments or API responses. A temporary client option file is removed after the process.
2. The dump and manifest are packaged as exactly `educatrak.sql` and `manifest.json`; the manifest records EducatraK metadata and the SQL SHA-256. The completed ZIP is reopened and checked before copying.
3. Each enabled local destination receives an atomic temporary copy under:

   ```text
   <location>/.educatrak/
     educatrak.json
     backups/YYYY/MM/educatrak-YYYY-MM-DD_at_HH-mm[-N].zip
     logs/backup-YYYY-MM.log
   ```

   `-N` is used when a same-minute name already exists. The copy is checksummed before final rename. No `.cliniq` files or unrelated files enter retention.
4. Folder browsing lists host drives and directory names only. It excludes network paths and directory symlinks; the API revalidates local-drive membership, application-folder exclusion, directory existence, and writability.
5. Each archive contains the full student billing database. Treat it as sensitive data: grant the web/scheduler account and authorized IT operators access to the application storage work directory and configured backup folders only. Confirm NTFS permissions and external-drive availability on the deployment host.

Retention follows the EducatraK archive-name pattern only: retain every archive from the last two calendar days, the newest archive from each of the last 30 days, the newest archive from each of the current and prior 11 ISO weeks, and the newest archive from each of the current and prior 11 months. Files outside that exact pattern are ignored.

## Trigger and schedule behavior

- Daily time defaults to 4:00 PM and is configurable in Backup Settings; calculations use `Asia/Manila`.
- `educatrak:check-backup` records a heartbeat and checks every minute. It selects the latest elapsed daily window, including the previous day when the computer resumes before today's configured time. Any manual, sign-out, scheduled, or failed attempt in that window counts, preventing minute-by-minute retries.
- One shared cache lock protects manual, scheduled, and sign-out runs. A run left `running` for more than an hour is recorded as failed by the scheduler. The scheduler continues to heartbeat while a longer backup runs.
- The page warns when the latest success is more than 48 hours old, an enabled location has not succeeded within 48 hours, a location is unavailable, a daily window is overdue, or the scheduler heartbeat is older than three minutes.
- Logout is returned before the deferred sign-out run. Its failure is reported and recorded without changing logout success. It uses the same lock and service as other triggers.

## Live API

All routes are under `/api`, require an active authenticated session, and also require the password-change gate.

| Route | Capability | Behavior |
|---|---|---|
| `GET /backups[?summary=1]` | `backup.view` | Overview, latest run, history (100 entries, or one for summary), schedule, heartbeat, staleness, locations, and availability. Absolute destination paths are removed for view-only roles. |
| `POST /backups` | `backup.manage` | Manual run. `201` on success, `500` with recorded sanitized failure, `409` when the shared lock is held. |
| `POST /backups/{backupRecord}/verify` | `backup.manage` | Records who manually checked the latest successful archive and when. It does not perform a restore. |
| `GET /backups/locations` | `backup.view` | Current locations and availability; absolute paths are Administrator-only. |
| `GET /backups/folders?path=...` | `backup.manage` | Host drives or child directory names; invalid/inaccessible paths return `422`. |
| `POST /backups/locations` | `backup.manage` | Adds `{label,path}` after server-side path validation. Duplicate paths return `422`. |
| `PATCH /backups/locations/{location}` | `backup.manage` | Enables/disables `{enabled:boolean}`; disabling the final enabled location returns `422`. |
| `GET /settings/backup`, `PUT /settings/backup` | `backup.manage` | Reads or saves `{time:HH:mm,signOutBackup:boolean}`. Validation errors use Laravel's `{message,errors}` response. |

Backup lifecycle events, location changes, verification, and settings changes are audited. Failed destinations remain visible even when another destination succeeds.

## Windows scheduler operations

The Laravel schedule retains billing recalculation and expired-user archive processing and adds `educatrak:check-backup` every minute. The helper scripts create or inspect only the named `EducatraK Scheduler` task:

```powershell
.\scripts\scheduler.ps1 -Action status
.\scripts\scheduler.ps1 -Action install -PhpPath 'C:\path\to\php.exe' -DryRun
.\scripts\scheduler.ps1 -Action install -PhpPath 'C:\path\to\php.exe'
.\scripts\scheduler.test.ps1 -PhpPath 'C:\path\to\php.exe'
.\scripts\scheduler.ps1 -Action remove
```

The selected PHP must be 8.4.1+ with `pdo_mysql` and `zip`, and must run this Laravel project. The task runs `artisan schedule:run` from `backend/` every minute as the current Windows account; parallel task launches preserve the heartbeat while a run is active, and the application lock prevents duplicate backup work. The temporary-task test uses a unique task name and removes it in `finally`. Do not install the production task on a deployment host without deployment-owner authorization. After setup, inspect `schedule:list`, `scheduler:status`, the Backups page heartbeat, and access to each configured local drive.

The root npm aliases are `scheduler:install`, `scheduler:status`, `scheduler:test`, and `scheduler:remove`. Set `EDUCATRAK_PHP_PATH` or pass `-PhpPath`; detection checks PATH and never assumes XAMPP.

## Validation status and open operational proof

The isolated backup flow was exercised on December 3, 2026, using Oracle MySQL Community Server 8.4.13.1 bound to `127.0.0.1:33484` and a dedicated fictional-data source schema. All 24 Laravel migrations completed on MySQL 8.4 after shortening the location-result composite unique-key name to `backup_loc_result_pair_unique`; `migrate --pretend` on the restored copy reported nothing pending. An Administrator authenticated in Chrome, selected a temporary host folder, created and verified a real ZIP backup, and restored the saved schedule to 16:00. The archive contained `educatrak.sql` and `manifest.json`; archive and SQL SHA-256 values matched their records. Restore succeeded; 39 nonvolatile table counts matched the dump snapshot. Differences in post-snapshot `audit_entries` and `backup_location_results`, plus ephemeral `cache_locks`, are expected because those rows are written during/after backup completion. A Super Admin browser check confirmed read-only access, no absolute path disclosure, and no horizontal overflow at 390px. The full Laravel suite passed (239 tests, 237 passed, 2 skipped; 2,282 assertions).

The existing XAMPP MariaDB on port 3306 was not accessed during the isolated verification above. Under the user's later explicit instruction, the named backup schema migration was applied to that target; see the live deployment status below. The disposable MySQL instance, schemas, account and files were isolated under a unique temporary directory. No production Task Scheduler task was installed: the temporary scheduler integration helper passed PHP/extension preflight, then Windows denied registration (Access is denied); inspection found no test task remained. Keep B09 open for scheduler installation/operation on the deployment host, its configured destination and scheduled execution, and owner acceptance. The isolated checks do not establish production deployment readiness.

### Live backup-schema migration Thursday, December 03, 2026 — 16:37:54 Asia/Manila

After explicit user instruction to preflight and apply only the backup migration, verified Laravel's effective target as 127.0.0.1:3306/educatrak, server version MariaDB 10.11.19. The target had 39 InnoDB tables, 18 applied migrations, and the named migration pending; the two new backup tables were absent, and backup_records had zero rows. Two unrelated migrations remained pending and were excluded from the command. Created a fresh SQL snapshot at D:\EducatraKBackups\database\phase-5d\educatrak-pre-backup-location-migration-20261203.sql (148,537 bytes; SHA-256 daa79723720bf93231b08f1bdbf550f969c12ef1cc6f44acac52b029a430d09b). Its ACL is limited to SYSTEM and the current operator. The host denied the BitLocker status query; this path is on the previously owner-verified protected D: volume.

The path-limited migration completed successfully in 139.58 ms. Post-checks found 41 tables, 19 applied migrations with only the named migration added, the two unrelated migrations still pending, both new backup tables present and empty, expected nullable verification columns and foreign keys/indexes, and zero orphan location results. The SHA-256 of all unaffected table row counts matched the pre-migration value; backup_records remains empty. The migration was applied while web listeners remained available; no other database sessions were present during preflight. Reload the Administrator and Super Admin Backups screens to confirm the original SQLSTATE is gone. No application-generated ZIP backup run, scheduler installation, or additional migration was performed; the native SQL snapshot above is retained.

### Backup dump-client failure follow-up ? Thursday, December 03, 2026 — 17:17:14 Asia/Manila

The user's manual run failed because BACKUP_MYSQLDUMP_PATH was unset and PATH resolved mysqldump to the XAMPP MariaDB 10.11.19 client, while the service requires a MySQL 8.4 client. Installed the previously validated MySQL Community mysqldump 8.4.13 client files under the operator's LocalAppData and set BACKUP_MYSQLDUMP_PATH in the local backend/.env. Laravel config:show resolves the new absolute executable; the running PHP server is owned by the same operator, and Laravel has no cached config file.

The MySQL 8.4.13 client completed a full SQL dump of the current 127.0.0.1:3306/educatrak MariaDB 10.11.19 source (148,172 bytes, SHA-256 045626aea579f34e21d2131ef696af05abc80e26c369813154a25d53e8cbd83a) with a completion marker. The test SQL snapshot is retained on the restricted D: backup volume. This verifies the dump-client step; an authenticated application-generated ZIP run and restore of this real dataset were not performed. The database engine is still XAMPP MariaDB and remains inconsistent with the approved standalone MySQL 8.4 deployment specification. Refresh the Administrator page and retry one backup to confirm the application path. The scheduler remains uninstalled, so the navigation warning will persist until its heartbeat and a successful scheduled backup are established.
