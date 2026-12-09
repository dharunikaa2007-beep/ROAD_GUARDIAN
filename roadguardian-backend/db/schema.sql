-- ============================================================
-- RoadGuardian — schema.sql
-- Run this once against the MySQL server (wherever it lives).
--
--   mysql -h <DB_HOST> -P <DB_PORT> -u <DB_USER> -p < db/schema.sql
--
-- This is the ORIGINAL documented schema, with the specific,
-- documented extensions from the backend integration review:
--
--   1. `Authentication` table REMOVED. It duplicated `Users`'
--      password column and had no path to keep the two in sync.
--      Users.PasswordHash is now the single canonical credential
--      field for citizens.
--   2. `Location` gains Latitude/Longitude. The Map View plots
--      real coordinates; without these columns there is nothing
--      to plot.
--   3. `Officer` gains Email, PasswordHash, Role, Rating and
--      session-related nullability so officers AND admins can log
--      in through one shared staff table. Role distinguishes
--      'officer' from 'admin'. DepartmentID is nullable so an
--      Admin account is not forced to belong to a department.
--   4. New `Sessions` table (session-table auth, not JWT, per
--      project requirement). One row per active login. Because a
--      session can belong to either a Users row or an Officer row,
--      AccountID is NOT a foreign key (MySQL can't FK to two
--      different tables from one column) — it's validated in
--      application code instead. Role tells the app which table
--      AccountID refers to.
--   5. New `Assignment` table (the "better option" from the
--      review) instead of just adding DepartmentID/OfficerID
--      directly to Complaint. Supports reassignment and a full
--      assignment history, and keeps "who is this currently
--      assigned to" as a simple "IsActive = TRUE" lookup.
--
-- If your instructor wants the ORIGINAL schema untouched, keep this
-- file as the documented diff — every change above has a one-line
-- reason tied to a specific frontend feature that cannot otherwise
-- be implemented (map markers, officer login, assignment history).
-- ============================================================

CREATE DATABASE IF NOT EXISTS roadguardian
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE roadguardian;

SET FOREIGN_KEY_CHECKS = 0;

-- ---------- Users (citizens) ----------
DROP TABLE IF EXISTS `Users`;
CREATE TABLE `Users` (
  `UserID`        INT AUTO_INCREMENT PRIMARY KEY,
  `Name`          VARCHAR(120)  NOT NULL,
  `Email`         VARCHAR(190)  NOT NULL,
  `Phone`         VARCHAR(20)   NULL,
  `PasswordHash`  VARCHAR(255)  NOT NULL,
  `Address`       VARCHAR(255)  NULL,
  `CreatedAt`     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_users_email` (`Email`)
) ENGINE=InnoDB;

-- ---------- ComplaintCategory (lookup) ----------
DROP TABLE IF EXISTS `ComplaintCategory`;
CREATE TABLE `ComplaintCategory` (
  `CategoryID`    INT AUTO_INCREMENT PRIMARY KEY,
  `CategoryName`  VARCHAR(100) NOT NULL,
  UNIQUE KEY `uq_category_name` (`CategoryName`)
) ENGINE=InnoDB;

-- ---------- Status (lookup) ----------
DROP TABLE IF EXISTS `Status`;
CREATE TABLE `Status` (
  `StatusID`      INT AUTO_INCREMENT PRIMARY KEY,
  `StatusName`    VARCHAR(50) NOT NULL,
  UNIQUE KEY `uq_status_name` (`StatusName`)
) ENGINE=InnoDB;

-- ---------- Location ----------
-- Latitude/Longitude added — see note #2 above.
DROP TABLE IF EXISTS `Location`;
CREATE TABLE `Location` (
  `LocationID`    INT AUTO_INCREMENT PRIMARY KEY,
  `Area`          VARCHAR(150) NULL,
  `Street`        VARCHAR(150) NULL,
  `Landmark`      VARCHAR(150) NULL,
  `City`          VARCHAR(100) NULL,
  `Pincode`       VARCHAR(15)  NULL,
  `Latitude`      DECIMAL(10,7) NULL,
  `Longitude`     DECIMAL(10,7) NULL
) ENGINE=InnoDB;

-- ---------- Department ----------
DROP TABLE IF EXISTS `Department`;
CREATE TABLE `Department` (
  `DepartmentID`   INT AUTO_INCREMENT PRIMARY KEY,
  `DepartmentName` VARCHAR(120) NOT NULL,
  `ContactNumber`  VARCHAR(20)  NULL,
  UNIQUE KEY `uq_department_name` (`DepartmentName`)
) ENGINE=InnoDB;

-- ---------- Officer (staff: officers AND admins) ----------
-- Merged staff table — see note #3 above. Role decides admin vs
-- officer. Rating is nullable and NOT auto-populated by this schema;
-- either compute it from resolved-complaint feedback later, or leave
-- it NULL and hide the rating UI until that exists — don't fabricate
-- a number.
DROP TABLE IF EXISTS `Officer`;
CREATE TABLE `Officer` (
  `OfficerID`      INT AUTO_INCREMENT PRIMARY KEY,
  `OfficerName`    VARCHAR(120) NOT NULL,
  `Email`          VARCHAR(190) NOT NULL,
  `PasswordHash`   VARCHAR(255) NOT NULL,
  `Phone`          VARCHAR(20)  NULL,
  `DepartmentID`   INT NULL,
  `Role`           ENUM('officer','admin') NOT NULL DEFAULT 'officer',
  `Rating`         DECIMAL(2,1) NULL,
  `CreatedAt`      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_officer_email` (`Email`),
  CONSTRAINT `fk_officer_department` FOREIGN KEY (`DepartmentID`)
    REFERENCES `Department` (`DepartmentID`) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- Complaint ----------
DROP TABLE IF EXISTS `Complaint`;
CREATE TABLE `Complaint` (
  `ComplaintID`    INT AUTO_INCREMENT PRIMARY KEY,
  `UserID`         INT NOT NULL,
  `CategoryID`     INT NOT NULL,
  `LocationID`     INT NOT NULL,
  `Description`    TEXT NULL,
  `Image`          VARCHAR(255) NULL,
  `DateReported`   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `Priority`       ENUM('Low','Medium','High','Critical') NOT NULL DEFAULT 'Medium',
  `StatusID`       INT NOT NULL,
  CONSTRAINT `fk_complaint_user` FOREIGN KEY (`UserID`)
    REFERENCES `Users` (`UserID`) ON DELETE CASCADE,
  CONSTRAINT `fk_complaint_category` FOREIGN KEY (`CategoryID`)
    REFERENCES `ComplaintCategory` (`CategoryID`),
  CONSTRAINT `fk_complaint_location` FOREIGN KEY (`LocationID`)
    REFERENCES `Location` (`LocationID`),
  CONSTRAINT `fk_complaint_status` FOREIGN KEY (`StatusID`)
    REFERENCES `Status` (`StatusID`),
  INDEX `idx_complaint_user` (`UserID`),
  INDEX `idx_complaint_status` (`StatusID`),
  INDEX `idx_complaint_category` (`CategoryID`),
  INDEX `idx_complaint_date` (`DateReported`)
) ENGINE=InnoDB;

-- ---------- Assignment ----------
-- The "better option" from the review — see note #5 above.
-- Query "who currently owns this complaint" with:
--   SELECT * FROM Assignment WHERE ComplaintID = ? AND IsActive = TRUE
DROP TABLE IF EXISTS `Assignment`;
CREATE TABLE `Assignment` (
  `AssignmentID`   INT AUTO_INCREMENT PRIMARY KEY,
  `ComplaintID`    INT NOT NULL,
  `DepartmentID`   INT NOT NULL,
  `OfficerID`      INT NOT NULL,
  `AssignedAt`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `AssignedBy`     INT NOT NULL COMMENT 'Officer.OfficerID of the admin who made the assignment',
  `IsActive`       BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT `fk_assignment_complaint` FOREIGN KEY (`ComplaintID`)
    REFERENCES `Complaint` (`ComplaintID`) ON DELETE CASCADE,
  CONSTRAINT `fk_assignment_department` FOREIGN KEY (`DepartmentID`)
    REFERENCES `Department` (`DepartmentID`),
  CONSTRAINT `fk_assignment_officer` FOREIGN KEY (`OfficerID`)
    REFERENCES `Officer` (`OfficerID`),
  CONSTRAINT `fk_assignment_assignedby` FOREIGN KEY (`AssignedBy`)
    REFERENCES `Officer` (`OfficerID`),
  INDEX `idx_assignment_complaint_active` (`ComplaintID`, `IsActive`),
  INDEX `idx_assignment_officer` (`OfficerID`)
) ENGINE=InnoDB;

-- ---------- RepairLog ----------
DROP TABLE IF EXISTS `RepairLog`;
CREATE TABLE `RepairLog` (
  `RepairID`       INT AUTO_INCREMENT PRIMARY KEY,
  `ComplaintID`    INT NOT NULL,
  `OfficerID`      INT NOT NULL,
  `RepairDate`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `Remarks`        TEXT NULL,
  `StatusID`       INT NOT NULL,
  CONSTRAINT `fk_repairlog_complaint` FOREIGN KEY (`ComplaintID`)
    REFERENCES `Complaint` (`ComplaintID`) ON DELETE CASCADE,
  CONSTRAINT `fk_repairlog_officer` FOREIGN KEY (`OfficerID`)
    REFERENCES `Officer` (`OfficerID`),
  CONSTRAINT `fk_repairlog_status` FOREIGN KEY (`StatusID`)
    REFERENCES `Status` (`StatusID`),
  INDEX `idx_repairlog_complaint` (`ComplaintID`)
) ENGINE=InnoDB;

-- ---------- Sessions (session-table auth, not JWT) ----------
-- See note #4 above for why AccountID isn't a foreign key.
DROP TABLE IF EXISTS `Sessions`;
CREATE TABLE `Sessions` (
  `SessionID`   INT AUTO_INCREMENT PRIMARY KEY,
  `Token`       CHAR(64) NOT NULL COMMENT 'random opaque token, never a JWT',
  `AccountID`   INT NOT NULL COMMENT 'Users.UserID or Officer.OfficerID depending on Role',
  `Role`        ENUM('user','officer','admin') NOT NULL,
  `CreatedAt`   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ExpiresAt`   DATETIME NOT NULL,
  `UserAgent`   VARCHAR(255) NULL,
  `IPAddress`   VARCHAR(45) NULL,
  UNIQUE KEY `uq_sessions_token` (`Token`),
  INDEX `idx_sessions_account` (`AccountID`, `Role`),
  INDEX `idx_sessions_expiry` (`ExpiresAt`)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;
