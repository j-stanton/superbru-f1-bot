-- Tables for the Superbru F1 Agent. Safe to re-run (CREATE TABLE IF NOT EXISTS).
-- Keys are OpenF1 identifiers (circuit_key, meeting_key, session_key).

CREATE TABLE IF NOT EXISTS circuits (
  circuit_key   INT UNSIGNED NOT NULL,
  short_name    VARCHAR(100) NULL,
  location      VARCHAR(100) NULL,
  country_name  VARCHAR(100) NULL,
  country_code  VARCHAR(10)  NULL,
  PRIMARY KEY (circuit_key)
);

CREATE TABLE IF NOT EXISTS meetings (
  meeting_key   INT UNSIGNED NOT NULL,
  circuit_key   INT UNSIGNED NOT NULL,
  year          SMALLINT UNSIGNED NOT NULL,
  country_name  VARCHAR(100) NULL,
  date_start    DATETIME NOT NULL,
  PRIMARY KEY (meeting_key),
  KEY idx_meetings_year (year),
  FOREIGN KEY (circuit_key) REFERENCES circuits (circuit_key)
);

CREATE TABLE IF NOT EXISTS sessions (
  session_key   INT UNSIGNED NOT NULL,
  meeting_key   INT UNSIGNED NOT NULL,
  circuit_key   INT UNSIGNED NOT NULL,
  session_type  VARCHAR(50)  NOT NULL,  -- Practice | Qualifying | Race
  session_name  VARCHAR(100) NOT NULL,  -- e.g. "Practice 1", "Sprint Qualifying"
  date_start    DATETIME NOT NULL,
  date_end      DATETIME NOT NULL,
  year          SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (session_key),
  KEY idx_sessions_meeting (meeting_key),
  KEY idx_sessions_circuit_type (circuit_key, session_type, year),
  FOREIGN KEY (meeting_key) REFERENCES meetings (meeting_key),
  FOREIGN KEY (circuit_key) REFERENCES circuits (circuit_key)
);

CREATE TABLE IF NOT EXISTS drivers (
  driver_number INT UNSIGNED NOT NULL,
  year          SMALLINT UNSIGNED NOT NULL,
  first_name    VARCHAR(100) NULL,
  last_name     VARCHAR(100) NULL,
  team_name     VARCHAR(100) NULL,
  PRIMARY KEY (driver_number, year)
);

CREATE TABLE IF NOT EXISTS session_results (
  session_key      INT UNSIGNED NOT NULL,
  driver_number    INT UNSIGNED NOT NULL,
  year             SMALLINT UNSIGNED NOT NULL,
  position         INT UNSIGNED NOT NULL,
  duration_seconds DECIMAL(10,3) NULL,  -- race time / best lap (non-qualifying)
  q1_seconds       DECIMAL(10,3) NULL,
  q2_seconds       DECIMAL(10,3) NULL,
  q3_seconds       DECIMAL(10,3) NULL,
  PRIMARY KEY (session_key, driver_number),
  FOREIGN KEY (session_key) REFERENCES sessions (session_key)
);

CREATE TABLE IF NOT EXISTS standings (
  session_key   INT UNSIGNED NOT NULL,  -- the race the snapshot was taken after
  driver_number INT UNSIGNED NOT NULL,
  year          SMALLINT UNSIGNED NOT NULL,
  position      INT UNSIGNED NOT NULL,
  points        DECIMAL(6,1) NOT NULL,
  PRIMARY KEY (session_key, driver_number),
  FOREIGN KEY (session_key) REFERENCES sessions (session_key)
);
