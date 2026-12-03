<?php

return [
    /*
     * Opening-balance ledger import (SRS v3.0). Rows dated after this cutover date are rejected.
     * Unset means no batch can pass validation until the approved cutover date is configured.
     */
    'ledger_cutover_date' => env('LEDGER_CUTOVER_DATE'),

    'ledger_import' => [
        'max_file_kilobytes' => 1024,
        'max_rows' => 2000,
    ],

    /* Local MySQL 8.4 backups. Destinations and schedule are managed in the database. */
    'backup' => [
        'connection' => env('BACKUP_DB_CONNECTION', env('DB_CONNECTION', 'mysql')),
        'mysqldump_path' => env('BACKUP_MYSQLDUMP_PATH', 'mysqldump'),
        'timeout_seconds' => (int) env('BACKUP_TIMEOUT_SECONDS', 900),
    ],
];
