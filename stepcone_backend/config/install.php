<?php
// First run on a new server: creates the tables the website needs (only the ones that are missing) and loads the
// GMRIT student logins from ops/data/gmrit_student_logins.sql. That file uses INSERT IGNORE, so an account that
// already exists is never changed. It runs once: a marker file in admin_api/state stops it running again.
// Safe on an existing database (CREATE TABLE IF NOT EXISTS). No phpMyAdmin step is needed.

function sc_install_marker(): string
{
    return dirname(__DIR__) . '/admin_api/state/installed_v1.txt';
}

function sc_schema_sql(): array
{
    return [
        "CREATE TABLE IF NOT EXISTS gmrit (
          id INT AUTO_INCREMENT PRIMARY KEY,
          username VARCHAR(120), affiliated VARCHAR(2) DEFAULT '1',
          jntu VARCHAR(40), jntuno VARCHAR(40), email VARCHAR(160) UNIQUE, mobile VARCHAR(20),
          term VARCHAR(20), branch VARCHAR(60), section VARCHAR(20), gender VARCHAR(20),
          pass VARCHAR(255), isLoggedIn VARCHAR(2) DEFAULT '0',
          TransStatus VARCHAR(20) NULL, TransId VARCHAR(60) NULL, profilepic VARCHAR(200) NULL
        ) DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS non_gmrit (
          id INT AUTO_INCREMENT PRIMARY KEY,
          username VARCHAR(120), affiliated VARCHAR(2) DEFAULT '0',
          clg_name VARCHAR(200), email VARCHAR(160) UNIQUE, mobile VARCHAR(20),
          term VARCHAR(20), branch VARCHAR(60), gender VARCHAR(20),
          pass VARCHAR(255), isLoggedIn VARCHAR(2) DEFAULT '0',
          accomodation VARCHAR(2) DEFAULT '0', stepcone_id VARCHAR(40) NULL,
          paid_amount DECIMAL(10,2) DEFAULT 0, TransStatus VARCHAR(20) NULL, TransId VARCHAR(60) NULL,
          discount VARCHAR(10) NULL, profilepic VARCHAR(200) NULL
        ) DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS events (
          id INT AUTO_INCREMENT PRIMARY KEY,
          Affiliated VARCHAR(2), Eventname VARCHAR(200), Teamname VARCHAR(200), Teamsize VARCHAR(10),
          email VARCHAR(160), name VARCHAR(120), mobile VARCHAR(20), teamId VARCHAR(20),
          amount VARCHAR(20), TransStatus VARCHAR(20), TransId VARCHAR(60),
          created TIMESTAMP DEFAULT CURRENT_TIMESTAMP, KEY(teamId), KEY(TransId)
        ) DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS bulk_registrations (
          id INT AUTO_INCREMENT PRIMARY KEY,
          txnid VARCHAR(60) UNIQUE, college VARCHAR(200), faculty VARCHAR(120),
          amount_paid VARCHAR(20), package VARCHAR(10), student_count VARCHAR(10),
          students_json MEDIUMTEXT, reg_date DATETIME, status VARCHAR(20)
        ) DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS queries (
          id INT AUTO_INCREMENT PRIMARY KEY,
          username VARCHAR(120), query TEXT, email VARCHAR(160), mobile VARCHAR(20),
          reply TEXT NULL, status VARCHAR(2) DEFAULT '0', raisedQuery TEXT NULL,
          created TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) DEFAULT CHARSET=utf8mb4",
    ];
}

function sc_install_once(PDO $db): void
{
    static $checked = false;
    if ($checked) return;
    $checked = true;

    $mark = sc_install_marker();
    if (is_file($mark)) return;
    $state = dirname($mark);
    if (!is_dir($state)) @mkdir($state, 0750, true);
    // without a writable state folder the marker cannot be saved, and the import would repeat on every visit
    if (!is_dir($state) || !is_writable($state)) {
        error_log('[install] admin_api/state is not writable; first-run setup skipped');
        return;
    }
    $lock = @fopen($state . '/install.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return;   // another visitor's request is doing it right now

    $oldMode = $db->getAttribute(PDO::ATTR_ERRMODE);
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    try {
        clearstatcache(true, $mark);
        if (is_file($mark)) return;
        foreach (sc_schema_sql() as $sql) $db->exec($sql);

        $added = 0;
        $file = dirname(__DIR__) . '/ops/data/gmrit_student_logins.sql';
        if (is_file($file)) {
            @set_time_limit(120);
            foreach (preg_split('/;\s*\R/', (string) file_get_contents($file)) as $stmt) {
                $stmt = trim($stmt);
                if ($stmt === '') continue;
                $n = $db->exec($stmt);
                if (is_int($n) && stripos($stmt, 'INSERT') !== false) $added += $n;
            }
        }
        @file_put_contents($mark, date('c') . " tables ready; student logins added: $added\n", LOCK_EX);
    } catch (Throwable $e) {
        error_log('[install] ' . $e->getMessage());
    } finally {
        $db->setAttribute(PDO::ATTR_ERRMODE, $oldMode);
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}
