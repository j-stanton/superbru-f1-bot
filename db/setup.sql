-- One-off setup: creates the database and an app user, then loads the schema.
-- Edit the password below (and match it in .env), then run from the repo root:
--   mysql -u root -p < db/setup.sql

CREATE DATABASE IF NOT EXISTS superbru_f1 CHARACTER SET utf8mb4;

CREATE USER IF NOT EXISTS 'superbru_f1'@'localhost' IDENTIFIED BY 'change_me';
GRANT ALL PRIVILEGES ON superbru_f1.* TO 'superbru_f1'@'localhost';
FLUSH PRIVILEGES;

USE superbru_f1;
SOURCE db/schema.sql;
