# STEPCONE 2027 Database

This folder keeps all database artifacts cleanly separated from application code:

- `schema.sql` — Clean table definitions (DDL only, no PII or student passwords), tracked in Git.
- `seeds/` — Private initial student login seed (`gmrit_student_logins.sql`, gitignored).
- `backups/` — Compressed database dumps created by `backend/ops/backup.php` (gitignored).

## Quick Setup (MySQL / MariaDB)

```bash
mysql -u root -e "CREATE DATABASE IF NOT EXISTS stepcone_2027 CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;"
mysql -u root stepcone_2027 < db/schema.sql
# Optional (if restoring initial GMRIT student logins):
mysql -u root stepcone_2027 < db/seeds/gmrit_student_logins.sql
```

Or run the built-in CLI backup / restore tools from `backend/`:

```bash
php ops/backup.php
php ops/restore.php ../db/backups/<backup-file>.sql.gz --into=stepcone_2027 --force-live
```
