-- STEPCONE 2027 Complete Database Schema (MySQL 5.7+ / MariaDB 10.3+)
-- Safe to run multiple times (CREATE TABLE IF NOT EXISTS, no data is dropped).
-- Import via phpMyAdmin or CLI:
--   mysql -u root stepcone_2027 < db/schema.sql

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `gmrit` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(120) DEFAULT NULL,
  `affiliated` VARCHAR(2) DEFAULT '1',
  `jntu` VARCHAR(40) DEFAULT NULL,
  `jntuno` VARCHAR(40) DEFAULT NULL,
  `email` VARCHAR(160) DEFAULT NULL,
  `mobile` VARCHAR(20) DEFAULT NULL,
  `term` VARCHAR(20) DEFAULT NULL,
  `branch` VARCHAR(60) DEFAULT NULL,
  `section` VARCHAR(20) DEFAULT NULL,
  `gender` VARCHAR(20) DEFAULT NULL,
  `pass` VARCHAR(255) DEFAULT NULL,
  `isLoggedIn` VARCHAR(2) DEFAULT '0',
  `TransStatus` VARCHAR(20) DEFAULT NULL,
  `TransId` VARCHAR(60) DEFAULT NULL,
  `profilepic` VARCHAR(200) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `non_gmrit` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(120) DEFAULT NULL,
  `affiliated` VARCHAR(2) DEFAULT '0',
  `clg_name` VARCHAR(200) DEFAULT NULL,
  `email` VARCHAR(160) DEFAULT NULL,
  `mobile` VARCHAR(20) DEFAULT NULL,
  `term` VARCHAR(20) DEFAULT NULL,
  `branch` VARCHAR(60) DEFAULT NULL,
  `gender` VARCHAR(20) DEFAULT NULL,
  `pass` VARCHAR(255) DEFAULT NULL,
  `isLoggedIn` VARCHAR(2) DEFAULT '0',
  `accomodation` VARCHAR(2) DEFAULT '0',
  `stepcone_id` VARCHAR(40) DEFAULT NULL,
  `paid_amount` DECIMAL(10,2) DEFAULT 0.00,
  `TransStatus` VARCHAR(20) DEFAULT NULL,
  `TransId` VARCHAR(60) DEFAULT NULL,
  `discount` VARCHAR(10) DEFAULT NULL,
  `profilepic` VARCHAR(200) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `events` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `Affiliated` VARCHAR(2) DEFAULT NULL,
  `Eventname` VARCHAR(200) DEFAULT NULL,
  `Teamname` VARCHAR(200) DEFAULT NULL,
  `Teamsize` VARCHAR(10) DEFAULT NULL,
  `email` VARCHAR(160) DEFAULT NULL,
  `name` VARCHAR(120) DEFAULT NULL,
  `mobile` VARCHAR(20) DEFAULT NULL,
  `teamId` VARCHAR(20) DEFAULT NULL,
  `amount` VARCHAR(20) DEFAULT NULL,
  `TransStatus` VARCHAR(20) DEFAULT NULL,
  `TransId` VARCHAR(60) DEFAULT NULL,
  `created` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `attended` TINYINT(1) NOT NULL DEFAULT 0,
  `attended_at` DATETIME DEFAULT NULL,
  `attended_by` VARCHAR(60) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `teamId` (`teamId`),
  KEY `TransId` (`TransId`),
  KEY `idx_sc_events_event_status` (`Eventname`(120), `TransStatus`),
  KEY `idx_sc_events_email` (`email`(120)),
  KEY `idx_sc_events_status` (`TransStatus`),
  KEY `idx_sc_attended` (`attended`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `bulk_registrations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `txnid` VARCHAR(60) DEFAULT NULL,
  `college` VARCHAR(200) DEFAULT NULL,
  `faculty` VARCHAR(120) DEFAULT NULL,
  `amount_paid` VARCHAR(20) DEFAULT NULL,
  `package` VARCHAR(10) DEFAULT NULL,
  `student_count` VARCHAR(10) DEFAULT NULL,
  `students_json` MEDIUMTEXT DEFAULT NULL,
  `reg_date` DATETIME DEFAULT NULL,
  `status` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `txnid` (`txnid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `queries` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(120) DEFAULT NULL,
  `query` TEXT DEFAULT NULL,
  `email` VARCHAR(160) DEFAULT NULL,
  `mobile` VARCHAR(20) DEFAULT NULL,
  `reply` TEXT DEFAULT NULL,
  `status` VARCHAR(2) DEFAULT '0',
  `raisedQuery` TEXT DEFAULT NULL,
  `created` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `coordinators` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(60) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(160) DEFAULT NULL,
  `mobile` VARCHAR(20) DEFAULT NULL,
  `event_name` VARCHAR(200) NOT NULL,
  `dept` VARCHAR(80) NOT NULL DEFAULT '',
  `sub_dept` VARCHAR(40) DEFAULT NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'approved',
  `requested_at` DATETIME DEFAULT NULL,
  `reviewed_at` DATETIME DEFAULT NULL,
  `created` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  KEY `event_name` (`event_name`),
  KEY `status` (`status`),
  KEY `dept` (`dept`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `certificate_templates` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `event_name` VARCHAR(200) NOT NULL,
  `title` VARCHAR(160) NOT NULL DEFAULT 'CERTIFICATE OF PARTICIPATION',
  `subtitle` VARCHAR(160) NOT NULL DEFAULT 'IS PROUDLY PRESENTED TO',
  `body_text` TEXT NOT NULL,
  `accent_color` VARCHAR(20) NOT NULL DEFAULT '#1d6fb8',
  `secondary_color` VARCHAR(20) NOT NULL DEFAULT '#1a7a34',
  `bg_image` VARCHAR(320) DEFAULT '',
  `signatory_left` VARCHAR(140) NOT NULL DEFAULT 'Dr. B. V. Suresh, Convenor',
  `signatory_right` VARCHAR(140) NOT NULL DEFAULT 'Dr. C. L. V. R. S. V. Prasad, Principal',
  `layout_json` TEXT DEFAULT NULL,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `event_name` (`event_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `certificates` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `cert_id` VARCHAR(32) NOT NULL,
  `event_row_id` INT NOT NULL,
  `Eventname` VARCHAR(200) NOT NULL,
  `teamId` VARCHAR(40) NOT NULL DEFAULT '',
  `team_name` VARCHAR(140) NOT NULL DEFAULT '',
  `award_label` VARCHAR(80) NOT NULL DEFAULT 'PARTICIPATION',
  `recipient_name` VARCHAR(140) NOT NULL,
  `recipient_email` VARCHAR(160) NOT NULL,
  `branch` VARCHAR(60) NOT NULL DEFAULT '',
  `college` VARCHAR(200) NOT NULL DEFAULT 'GMRIT',
  `status` VARCHAR(16) NOT NULL DEFAULT 'issued',
  `image_path` VARCHAR(320) DEFAULT '',
  `emailed_at` DATETIME DEFAULT NULL,
  `issued_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `issued_by` VARCHAR(60) NOT NULL DEFAULT 'admin',
  `revoked_at` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cert_id` (`cert_id`),
  UNIQUE KEY `uq_cert_event_row` (`event_row_id`),
  KEY `idx_cert_event` (`Eventname`),
  KEY `idx_cert_email` (`recipient_email`),
  KEY `idx_cert_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
