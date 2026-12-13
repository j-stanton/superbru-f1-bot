-- Tables for the Superbru F1 Agent. Safe to re-run (CREATE TABLE IF NOT EXISTS).
-- Keys are OpenF1 identifiers (circuit_key, meeting_key, session_key).
-- All timestamps are UTC.

CREATE TABLE IF NOT EXISTS circuits (
  circuit_key   INT NOT NULL,
  short_name    VARCHAR(100) NULL,
  location      VARCHAR(100) NULL,
  country_name  VARCHAR(100) NULL,
  country_code  VARCHAR(10)  NULL,
  PRIMARY KEY (circuit_key)
);

CREATE TABLE IF NOT EXISTS meetings (
  meeting_key   INT NOT NULL,
  circuit_key   INT NOT NULL,
  year          SMALLINT NOT NULL,
  country_name  VARCHAR(100) NULL,
  date_start    DATETIME NULL,
  PRIMARY KEY (meeting_key),
  FOREIGN KEY (circuit_key) REFERENCES circuits (circuit_key)
);

CREATE TABLE IF NOT EXISTS sessions (
  session_key   INT NOT NULL,
  meeting_key   INT NOT NULL,
  circuit_key   INT NOT NULL,
  session_type  VARCHAR(20)  NOT NULL,  -- Practice | Qualifying | Race (includes sprints)
  session_name  VARCHAR(50)  NOT NULL,  -- e.g. "Practice 1", "Sprint", "Race"
  date_start    DATETIME NULL,
  date_end      DATETIME NULL,
  year          SMALLINT NOT NULL,
  PRIMARY KEY (session_key),
  FOREIGN KEY (meeting_key) REFERENCES meetings (meeting_key),
  FOREIGN KEY (circuit_key) REFERENCES circuits (circuit_key)
);

CREATE TABLE IF NOT EXISTS drivers (
  driver_number INT NOT NULL,
  year          SMALLINT NOT NULL,
  first_name    VARCHAR(50)  NULL,
  last_name     VARCHAR(50)  NULL,
  team_name     VARCHAR(100) NULL,
  PRIMARY KEY (driver_number, year)
);

CREATE TABLE IF NOT EXISTS session_results (
  session_key      INT NOT NULL,
  driver_number    INT NOT NULL,
  year             SMALLINT NOT NULL,
  position         INT NULL,
  duration_seconds DECIMAL(10,3) NULL,  -- race time / best lap (non-qualifying)
  q1_seconds       DECIMAL(10,3) NULL,
  q2_seconds       DECIMAL(10,3) NULL,
  q3_seconds       DECIMAL(10,3) NULL,
  PRIMARY KEY (session_key, driver_number),
  FOREIGN KEY (session_key) REFERENCES sessions (session_key),
  FOREIGN KEY (driver_number, year) REFERENCES drivers (driver_number, year)
);

CREATE TABLE IF NOT EXISTS standings (
  session_key   INT NOT NULL,  -- the race the snapshot was taken after
  driver_number INT NOT NULL,
  year          SMALLINT NOT NULL,
  position      INT NULL,
  points        INT NULL,
  PRIMARY KEY (session_key, driver_number),
  FOREIGN KEY (session_key) REFERENCES sessions (session_key),
  FOREIGN KEY (driver_number, year) REFERENCES drivers (driver_number, year)
);

-- Fastest lap of each race/sprint, from OpenF1 /laps.
CREATE TABLE IF NOT EXISTS fastest_laps (
  session_key   INT NOT NULL,
  driver_number INT NOT NULL,
  year          SMALLINT NOT NULL,
  lap_seconds   DECIMAL(10,3) NOT NULL,
  PRIMARY KEY (session_key),
  FOREIGN KEY (session_key) REFERENCES sessions (session_key)
);

-- Every generated prediction, so one of them can be locked in as picks.
CREATE TABLE IF NOT EXISTS predictions (
  id             INT NOT NULL AUTO_INCREMENT,
  meeting_key    INT NOT NULL,
  model          VARCHAR(150) NULL,
  pole_position  VARCHAR(150) NOT NULL,  -- driver names as the model wrote them
  top10          JSON NOT NULL,
  fastest_lap    VARCHAR(150) NOT NULL,
  sprint_team    VARCHAR(100) NULL,      -- sprint weekends only
  reasoning      TEXT NULL,
  confidence     VARCHAR(20) NULL,
  created_at     DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_predictions_meeting (meeting_key),
  FOREIGN KEY (meeting_key) REFERENCES meetings (meeting_key)
);

-- The locked-in picks: at most one set per race weekend.
CREATE TABLE IF NOT EXISTS picks (
  meeting_key        INT NOT NULL,
  prediction_id      INT NOT NULL,
  pole_driver        INT NOT NULL,   -- driver numbers
  top10_drivers      JSON NOT NULL,
  fastest_lap_driver INT NOT NULL,
  locked_at          DATETIME NOT NULL,
  PRIMARY KEY (meeting_key),
  FOREIGN KEY (meeting_key) REFERENCES meetings (meeting_key),
  FOREIGN KEY (prediction_id) REFERENCES predictions (id)
);

-- Sprint weekends: the team pick, lockable on its own.
CREATE TABLE IF NOT EXISTS sprint_picks (
  meeting_key   INT NOT NULL,
  team_name     VARCHAR(100) NOT NULL,
  locked_at     DATETIME NOT NULL,
  PRIMARY KEY (meeting_key),
  FOREIGN KEY (meeting_key) REFERENCES meetings (meeting_key)
);

-- Starting grid, keyed by the Qualifying session that set it. Position 1 is
-- pole after grid penalties.
CREATE TABLE IF NOT EXISTS starting_grid (
  session_key   INT NOT NULL,
  driver_number INT NOT NULL,
  year          SMALLINT NOT NULL,
  position      INT NOT NULL,
  PRIMARY KEY (session_key, driver_number),
  FOREIGN KEY (session_key) REFERENCES sessions (session_key)
);

-- Points each team scored in a sprint, with the driver line-up of that day.
CREATE TABLE IF NOT EXISTS sprint_teams (
  session_key   INT NOT NULL,
  team_name     VARCHAR(100) NOT NULL,
  points        DECIMAL(4,1) NOT NULL,
  best_position INT NOT NULL,
  PRIMARY KEY (session_key, team_name),
  FOREIGN KEY (session_key) REFERENCES sessions (session_key)
);
