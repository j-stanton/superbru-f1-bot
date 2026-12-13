-- One-off setup: creates the database and an app user, then loads the schema.
-- Edit the password below (and match it in .env), then run from the repo root
-- against your Docker MySQL container (named "mysql" here):
--   docker exec -i mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot' < db/setup.sql
--   docker exec -i mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot superbru_f1' < db/schema.sql
--
-- The user is '%' rather than 'localhost' because connections from your machine
-- reach a container through Docker's network.

CREATE DATABASE IF NOT EXISTS superbru_f1 CHARACTER SET utf8mb4;

CREATE USER IF NOT EXISTS 'superbru_f1'@'%' IDENTIFIED BY 'change_me';
GRANT ALL PRIVILEGES ON superbru_f1.* TO 'superbru_f1'@'%';
FLUSH PRIVILEGES;
