# Hosting and database tools (STEPCONE)

Command-line tools for the person who runs the server. None of them can be opened from the web (`ops/` is blocked by
`.htaccess`, and each script refuses to run outside a terminal). They read the database login from `admin_api/config.php`.

| Tool | What it does |
|---|---|
| `php ops/backup.php` | Dumps the whole database to a compressed file, checks it is complete, zips the saved website content, deletes the oldest copies, optionally copies to a second place |
| `php ops/restore.php FILE --into=NAME` | Restores a backup into a database. Refuses the live one unless `--force-live` |
| `php ops/db_tune.php [--apply]` | Adds the indexes the site's queries use (dry run by default) |
| `health.php` (web) | For uptime monitors: `{"status":"ok"}` (200) or `{"status":"degraded"}` (503) |

## 1. Backups (do this first)

Run once by hand to test:

    cd /var/www/html/stepcone/stepcone_backend      # your folder
    php ops/backup.php

By default the files go to a folder **next to** the website folder (`.../stepcone_backups`), so the web server can never serve them.
Choose another place with `--dir=`. Keep the newest 30 copies with `--keep=30`. Add a copy on another disk or drive with
`--copy-to=/mnt/other_disk/stepcone`. A backup that only lives on the same disk dies with that disk, so always set a second place
or sync the folder off the machine (Google Drive desktop, `rclone`, `scp`).

**Linux (cron)** — every hour during registrations, otherwise once a day. Edit with `crontab -e`:

    # hourly (peak weeks)
    5 * * * *  cd /var/www/html/stepcone/stepcone_backend && php ops/backup.php --keep=72 --copy-to=/mnt/backup2/stepcone >> /var/log/stepcone_backup.log 2>&1
    # or daily at 02:30
    30 2 * * * cd /var/www/html/stepcone/stepcone_backend && php ops/backup.php --keep=30 --copy-to=/mnt/backup2/stepcone >> /var/log/stepcone_backup.log 2>&1

**Windows (Task Scheduler)** — Action: start a program `C:\xampp\php\php.exe`, arguments `ops\backup.php --keep=30`,
start in `C:\path\to\stepcone\stepcone_backend`; trigger daily or hourly.

If `mysqldump` is not on the PATH, pass `--bin=/full/path/to/mysqldump` or add `'mysqldump' => '...'` to `admin_api/config.php`.
The backup files contain student data: keep the folder private (the tool sets it to owner/group only on Linux).

## 2. Restore drill (do it once before the event)

A backup you have never restored is only a guess. Restore into a scratch database and look at the row counts:

    # create an empty scratch database (once), as a MySQL admin:
    mysql -u root -p -e "CREATE DATABASE stepcone_restore_test CHARACTER SET utf8mb4; GRANT ALL ON stepcone_restore_test.* TO 'YOUR_DB_USER'@'localhost';"
    php ops/restore.php /path/to/stepcone-db-YYYYMMDD-HHMMSS.sql.gz --into=stepcone_restore_test

It prints each table with its row count; compare with the live database. Delete the scratch database afterwards.

To bring a dead server back: install PHP and MySQL, upload the site, restore the newest backup into an empty database with
`--force-live`, restore `admin_api/content` from the content zip, put `admin_api/config.php` back, test sign-in and one payment.

## 3. Uptime monitor

Point a free monitor (UptimeRobot, Better Stack) at

    https://gmrit.edu.in/stepcone/stepcone_backend/health.php

and alert on anything other than HTTP 200. It reports `degraded` when the database does not answer, the `admin_api/state`
folder is not writable, or the disk is under 10% free. (When you switch the site OFF from the app it answers 500 too, so you will
get an alert; that is expected.)

An admin can also open it with the admin token in the `X-Admin-Token` header for details: database speed, disk space, age of the
last backup, today's OTP mail counts, and warnings (backup older than 36 hours, OTP emails failing).

## 4. Database indexes

    php ops/backup.php            # always back up first
    php ops/db_tune.php           # shows what it would create
    php ops/db_tune.php --apply   # creates the missing indexes

It only adds indexes on `events` (event + status, email, status) and checks `gmrit` / `non_gmrit` emails. It never changes or deletes data.

## 5. MySQL / MariaDB settings worth having (my.cnf, then restart the database)

    [mysqld]
    character-set-server = utf8mb4
    collation-server     = utf8mb4_unicode_ci
    innodb_buffer_pool_size = 512M        # about 25% of the machine's RAM for a small server
    max_connections      = 100
    slow_query_log       = 1              # lets you see slow queries later
    long_query_time      = 1
    binlog_expire_logs_seconds = 604800   # if binary logging is on: keep a week, not forever

## 6. Server checklist (Oracle or any Linux VM)

- Open ports 80 and 443 in the cloud firewall **and** the machine's own firewall; reserve a fixed public IP.
- HTTPS with a free certificate (certbot); turn on the cloud provider's snapshots of the boot volume as well as these dump backups.
- Apache needs `mod_rewrite`, `mod_headers`, `mod_deflate` and `AllowOverride All` for the site folder (the `.htaccess` does speed, safety headers and clean URLs).
- Keep the MySQL port closed to the internet (bind to 127.0.0.1) unless the database is on another machine.
- Make `admin_api/state/` writable by the web server user.
