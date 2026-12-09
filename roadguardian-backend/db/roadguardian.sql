CREATE DATABASE  IF NOT EXISTS `roadguardian` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;
USE `roadguardian`;
-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: localhost    Database: roadguardian
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `assignment`
--

DROP TABLE IF EXISTS `assignment`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `assignment` (
  `AssignmentID` int NOT NULL AUTO_INCREMENT,
  `ComplaintID` int NOT NULL,
  `DepartmentID` int NOT NULL,
  `OfficerID` int NOT NULL,
  `AssignedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `AssignedBy` int NOT NULL COMMENT 'Officer.OfficerID of the admin who made the assignment',
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`AssignmentID`),
  KEY `fk_assignment_department` (`DepartmentID`),
  KEY `fk_assignment_assignedby` (`AssignedBy`),
  KEY `idx_assignment_complaint_active` (`ComplaintID`,`IsActive`),
  KEY `idx_assignment_officer` (`OfficerID`),
  CONSTRAINT `fk_assignment_assignedby` FOREIGN KEY (`AssignedBy`) REFERENCES `officer` (`OfficerID`),
  CONSTRAINT `fk_assignment_complaint` FOREIGN KEY (`ComplaintID`) REFERENCES `complaint` (`ComplaintID`) ON DELETE CASCADE,
  CONSTRAINT `fk_assignment_department` FOREIGN KEY (`DepartmentID`) REFERENCES `department` (`DepartmentID`),
  CONSTRAINT `fk_assignment_officer` FOREIGN KEY (`OfficerID`) REFERENCES `officer` (`OfficerID`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `assignment`
--

LOCK TABLES `assignment` WRITE;
/*!40000 ALTER TABLE `assignment` DISABLE KEYS */;
INSERT INTO `assignment` VALUES (1,2,2,2,'2026-09-06 18:47:48',5,1),(2,9,3,3,'2026-09-06 21:38:07',5,1),(3,11,1,1,'2026-09-07 17:19:54',5,1);
/*!40000 ALTER TABLE `assignment` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `complaint`
--

DROP TABLE IF EXISTS `complaint`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `complaint` (
  `ComplaintID` int NOT NULL AUTO_INCREMENT,
  `UserID` int NOT NULL,
  `CategoryID` int NOT NULL,
  `LocationID` int NOT NULL,
  `Description` text,
  `Image` varchar(255) DEFAULT NULL,
  `DateReported` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `Priority` enum('Low','Medium','High','Critical') NOT NULL DEFAULT 'Medium',
  `StatusID` int NOT NULL,
  PRIMARY KEY (`ComplaintID`),
  KEY `fk_complaint_location` (`LocationID`),
  KEY `idx_complaint_user` (`UserID`),
  KEY `idx_complaint_status` (`StatusID`),
  KEY `idx_complaint_category` (`CategoryID`),
  KEY `idx_complaint_date` (`DateReported`),
  CONSTRAINT `fk_complaint_category` FOREIGN KEY (`CategoryID`) REFERENCES `complaintcategory` (`CategoryID`),
  CONSTRAINT `fk_complaint_location` FOREIGN KEY (`LocationID`) REFERENCES `location` (`LocationID`),
  CONSTRAINT `fk_complaint_status` FOREIGN KEY (`StatusID`) REFERENCES `status` (`StatusID`),
  CONSTRAINT `fk_complaint_user` FOREIGN KEY (`UserID`) REFERENCES `users` (`UserID`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `complaint`
--

LOCK TABLES `complaint` WRITE;
/*!40000 ALTER TABLE `complaint` DISABLE KEYS */;
INSERT INTO `complaint` VALUES (1,1,1,1,'pothole','uploads/1788691884508-ebc091113d90.jpg','2026-09-06 16:21:24','High',3),(2,1,2,2,'street light not working','uploads/1788692932943-9509e8efd0e9.jpg','2026-09-06 16:38:53','Medium',1),(3,1,1,3,'high',NULL,'2026-09-06 19:13:00','High',1),(4,1,1,4,'high',NULL,'2026-09-06 19:13:23','High',1),(5,1,1,5,'high',NULL,'2026-09-06 19:13:45','Medium',1),(6,1,1,6,'hi','uploads/1788702249561-9f210a2c25a4.jpg','2026-09-06 19:14:09','Medium',1),(7,1,2,7,'hi',NULL,'2026-09-06 19:15:33','High',1),(8,1,1,8,'ejihde',NULL,'2026-09-06 19:34:34','Medium',1),(9,1,1,9,'hji',NULL,'2026-09-06 21:34:19','High',4),(10,1,2,10,'fgh',NULL,'2026-09-07 09:54:58','High',1),(11,1,3,11,'water logging',NULL,'2026-09-07 16:56:30','Low',4),(12,1,1,12,'hi',NULL,'2026-09-07 17:29:10','High',1);
/*!40000 ALTER TABLE `complaint` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `complaintcategory`
--

DROP TABLE IF EXISTS `complaintcategory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `complaintcategory` (
  `CategoryID` int NOT NULL AUTO_INCREMENT,
  `CategoryName` varchar(100) NOT NULL,
  PRIMARY KEY (`CategoryID`),
  UNIQUE KEY `uq_category_name` (`CategoryName`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `complaintcategory`
--

LOCK TABLES `complaintcategory` WRITE;
/*!40000 ALTER TABLE `complaintcategory` DISABLE KEYS */;
INSERT INTO `complaintcategory` VALUES (5,'Broken Signboard'),(4,'Fallen Tree'),(1,'Pothole'),(2,'Streetlight Fault'),(3,'Waterlogging');
/*!40000 ALTER TABLE `complaintcategory` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `department`
--

DROP TABLE IF EXISTS `department`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `department` (
  `DepartmentID` int NOT NULL AUTO_INCREMENT,
  `DepartmentName` varchar(120) NOT NULL,
  `ContactNumber` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`DepartmentID`),
  UNIQUE KEY `uq_department_name` (`DepartmentName`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `department`
--

LOCK TABLES `department` WRITE;
/*!40000 ALTER TABLE `department` DISABLE KEYS */;
INSERT INTO `department` VALUES (1,'Maintenance Dept.','0416-2200101'),(2,'Electrical Dept.','0416-2200102'),(3,'Campus Security','0416-2200103'),(4,'Horticulture Dept.','0416-2200104');
/*!40000 ALTER TABLE `department` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `location`
--

DROP TABLE IF EXISTS `location`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `location` (
  `LocationID` int NOT NULL AUTO_INCREMENT,
  `Area` varchar(150) DEFAULT NULL,
  `Street` varchar(150) DEFAULT NULL,
  `Landmark` varchar(150) DEFAULT NULL,
  `City` varchar(100) DEFAULT NULL,
  `Pincode` varchar(15) DEFAULT NULL,
  `Latitude` decimal(10,7) DEFAULT NULL,
  `Longitude` decimal(10,7) DEFAULT NULL,
  PRIMARY KEY (`LocationID`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `location`
--

LOCK TABLES `location` WRITE;
/*!40000 ALTER TABLE `location` DISABLE KEYS */;
INSERT INTO `location` VALUES (1,'vit',NULL,NULL,NULL,NULL,NULL,NULL),(2,'vit',NULL,NULL,NULL,NULL,12.9675519,79.1593181),(3,'vit',NULL,NULL,NULL,NULL,NULL,NULL),(4,'vit',NULL,NULL,NULL,NULL,12.9675766,79.1593267),(5,'vit',NULL,NULL,NULL,NULL,12.9675898,79.1593362),(6,'vit',NULL,NULL,NULL,NULL,12.9675997,79.1593408),(7,'vit',NULL,NULL,NULL,NULL,NULL,NULL),(8,'vit',NULL,NULL,NULL,NULL,NULL,NULL),(9,'vit',NULL,NULL,NULL,NULL,12.9675314,79.1593248),(10,'vit',NULL,NULL,NULL,NULL,12.9708802,79.1664038),(11,'vit',NULL,NULL,NULL,NULL,NULL,NULL),(12,'vit',NULL,NULL,NULL,NULL,12.9675645,79.1593715);
/*!40000 ALTER TABLE `location` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `officer`
--

DROP TABLE IF EXISTS `officer`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `officer` (
  `OfficerID` int NOT NULL AUTO_INCREMENT,
  `OfficerName` varchar(120) NOT NULL,
  `Email` varchar(190) NOT NULL,
  `PasswordHash` varchar(255) NOT NULL,
  `Phone` varchar(20) DEFAULT NULL,
  `DepartmentID` int DEFAULT NULL,
  `Role` enum('officer','admin') NOT NULL DEFAULT 'officer',
  `Rating` decimal(2,1) DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`OfficerID`),
  UNIQUE KEY `uq_officer_email` (`Email`),
  KEY `fk_officer_department` (`DepartmentID`),
  CONSTRAINT `fk_officer_department` FOREIGN KEY (`DepartmentID`) REFERENCES `department` (`DepartmentID`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `officer`
--

LOCK TABLES `officer` WRITE;
/*!40000 ALTER TABLE `officer` DISABLE KEYS */;
INSERT INTO `officer` VALUES (1,'R. Kumar','r.kumar@roadguardian.dev','$2b$10$067PxFtaWEAoqK1zI15yxuedT5YpKXkTrZLNnC0y2cxr4Ut6tWBCq','9840000001',1,'officer',4.9,'2026-09-06 16:11:33'),(2,'P. Singh','p.singh@roadguardian.dev','$2b$10$067PxFtaWEAoqK1zI15yxuedT5YpKXkTrZLNnC0y2cxr4Ut6tWBCq','9840000002',2,'officer',4.7,'2026-09-06 16:11:33'),(3,'M. Iyer','m.iyer@roadguardian.dev','$2b$10$067PxFtaWEAoqK1zI15yxuedT5YpKXkTrZLNnC0y2cxr4Ut6tWBCq','9840000003',3,'officer',4.6,'2026-09-06 16:11:33'),(4,'A. Nair','a.nair@roadguardian.dev','$2b$10$067PxFtaWEAoqK1zI15yxuedT5YpKXkTrZLNnC0y2cxr4Ut6tWBCq','9840000004',4,'officer',4.4,'2026-09-06 16:11:33'),(5,'Admin User','admin@roadguardian.dev','$2b$10$KPC1JfRH4mP268y8maguIOD.c7O0gRwm9IDB3F2roVGHeJ/f9BMj2','9840000000',NULL,'admin',NULL,'2026-09-06 16:11:33');
/*!40000 ALTER TABLE `officer` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `repairlog`
--

DROP TABLE IF EXISTS `repairlog`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `repairlog` (
  `RepairID` int NOT NULL AUTO_INCREMENT,
  `ComplaintID` int NOT NULL,
  `OfficerID` int NOT NULL,
  `RepairDate` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `Remarks` text,
  `StatusID` int NOT NULL,
  PRIMARY KEY (`RepairID`),
  KEY `fk_repairlog_officer` (`OfficerID`),
  KEY `fk_repairlog_status` (`StatusID`),
  KEY `idx_repairlog_complaint` (`ComplaintID`),
  CONSTRAINT `fk_repairlog_complaint` FOREIGN KEY (`ComplaintID`) REFERENCES `complaint` (`ComplaintID`) ON DELETE CASCADE,
  CONSTRAINT `fk_repairlog_officer` FOREIGN KEY (`OfficerID`) REFERENCES `officer` (`OfficerID`),
  CONSTRAINT `fk_repairlog_status` FOREIGN KEY (`StatusID`) REFERENCES `status` (`StatusID`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `repairlog`
--

LOCK TABLES `repairlog` WRITE;
/*!40000 ALTER TABLE `repairlog` DISABLE KEYS */;
INSERT INTO `repairlog` VALUES (1,1,5,'2026-09-06 16:35:55','nil',3),(2,2,5,'2026-09-06 19:08:40','done',4),(3,9,5,'2026-09-06 21:37:45','hi',1),(4,9,5,'2026-09-06 21:47:36',NULL,4),(5,2,5,'2026-09-06 21:53:59',NULL,1),(6,11,5,'2026-09-07 16:59:09',NULL,2),(7,11,1,'2026-09-07 17:41:05',NULL,4);
/*!40000 ALTER TABLE `repairlog` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sessions`
--

DROP TABLE IF EXISTS `sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sessions` (
  `SessionID` int NOT NULL AUTO_INCREMENT,
  `Token` char(64) NOT NULL COMMENT 'random opaque token, never a JWT',
  `AccountID` int NOT NULL COMMENT 'Users.UserID or Officer.OfficerID depending on Role',
  `Role` enum('user','officer','admin') NOT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ExpiresAt` datetime NOT NULL,
  `UserAgent` varchar(255) DEFAULT NULL,
  `IPAddress` varchar(45) DEFAULT NULL,
  PRIMARY KEY (`SessionID`),
  UNIQUE KEY `uq_sessions_token` (`Token`),
  KEY `idx_sessions_account` (`AccountID`,`Role`),
  KEY `idx_sessions_expiry` (`ExpiresAt`)
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sessions`
--

LOCK TABLES `sessions` WRITE;
/*!40000 ALTER TABLE `sessions` DISABLE KEYS */;
INSERT INTO `sessions` VALUES (5,'f22cfba1a4535c25d251129cefd7559ad57c737b4c17106d9c9724cbe1a21f4b',5,'admin','2026-09-06 16:41:01','2026-09-13 16:41:02','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(6,'fdd4d8c580f754290a9950905e6e588294c2522d56ec8f7766ceda28f9a418a1',1,'user','2026-09-06 19:11:14','2026-09-13 19:11:14','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(8,'1d1a53e439f14b359bfc7ad06a59fdcce9c3a7471e5fe8efa5b7bb509f966e60',1,'user','2026-09-06 19:12:09','2026-09-13 19:12:10','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(9,'fc86951fe6d16cc60e4062f57b6030f0da2a3a4ffaf7c17a5896470a69c7998b',1,'user','2026-09-06 19:12:36','2026-09-13 19:12:37','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(10,'b19296cd487063802926a7a78b97d0efe81be46ef523f79f20dd6a910731784e',1,'user','2026-09-06 19:15:18','2026-09-13 19:15:19','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(11,'8ae409ebd1187ed538c3386dfa820d73b216878d01e6f9f318db3d5ecbfb165d',5,'admin','2026-09-06 19:17:20','2026-09-13 19:17:21','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(17,'1fbcc5c1a8397f885a54aa3d339f095281fd59c690aa53742417b19ae4c6e519',5,'admin','2026-09-06 21:14:16','2026-09-13 21:14:16','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(18,'b13bcb905cf6472e3f0a9f030e6577bd6cf7ce8e8910c2ae2b10a8d62a6dec42',5,'admin','2026-09-06 21:14:48','2026-09-13 21:14:48','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(19,'bc208c2f4ff70e62669c36b5cc4cde404851856fcdc8335fb024019b37a76268',5,'admin','2026-09-06 21:18:58','2026-09-13 21:18:59','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(20,'51e67be980c8925f753a76669f9290d432b6f73be08e1ad0078f5d7c7bc63de6',5,'admin','2026-09-06 21:20:01','2026-09-13 21:20:02','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(21,'23ef3d0141cef0a55ddc8120765803c3c05dc747998921be5c93e74329f626c1',5,'admin','2026-09-06 21:21:04','2026-09-13 21:21:04','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(22,'ecf7a27e853b7aeb718c8b9d35b9bedf6bdd62e292e9c594e4eb8a37a2076d52',5,'admin','2026-09-06 21:22:44','2026-09-13 21:22:44','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1'),(30,'16a4bc906a23afdf356e0d1ad5c2afdbf864b8dedd89b041317e1623a86a0ca1',1,'officer','2026-09-07 17:39:51','2026-09-14 17:39:52','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0','::1');
/*!40000 ALTER TABLE `sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `status`
--

DROP TABLE IF EXISTS `status`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `status` (
  `StatusID` int NOT NULL AUTO_INCREMENT,
  `StatusName` varchar(50) NOT NULL,
  PRIMARY KEY (`StatusID`),
  UNIQUE KEY `uq_status_name` (`StatusName`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `status`
--

LOCK TABLES `status` WRITE;
/*!40000 ALTER TABLE `status` DISABLE KEYS */;
INSERT INTO `status` VALUES (2,'Assigned'),(3,'In Progress'),(1,'New'),(4,'Resolved');
/*!40000 ALTER TABLE `status` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `UserID` int NOT NULL AUTO_INCREMENT,
  `Name` varchar(120) NOT NULL,
  `Email` varchar(190) NOT NULL,
  `Phone` varchar(20) DEFAULT NULL,
  `PasswordHash` varchar(255) NOT NULL,
  `Address` varchar(255) DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`UserID`),
  UNIQUE KEY `uq_users_email` (`Email`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'Demo Citizen','citizen@roadguardian.dev','9840009999','$2b$10$cCVYEHas31IJTKuU7TQjyuUE698rdTRQNWmU3t2fBws7ybLhQ2MDi','VIT Vellore Campus','2026-09-06 16:11:33');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-09-12 21:46:34
