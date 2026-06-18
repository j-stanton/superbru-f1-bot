// src/importHelpers.js
// Shared upsert logic for turning raw OpenF1 responses into rows in our MySQL
// tables. Used by both scripts/importSeason.js (bulk backfill) and
// scripts/syncResults.js (incremental "save what just finished").

import { query } from './db.js';
import { fetchSessions, fetchDrivers, fetchSessionResults, fetchChampionshipStandings } from './openf1Client.js';
import { toMysqlDateTime } from './dateUtils.js';

// Upsert circuit + meeting + session rows for one raw OpenF1 session object.
export async function upsertSession(session) {
  const year = session.year ?? new Date(session.date_start).getFullYear();
  const dateStart = toMysqlDateTime(session.date_start);
  const dateEnd = toMysqlDateTime(session.date_end);

  await query(
    `INSERT INTO circuits (circuit_key, short_name, location, country_name, country_code)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE short_name = VALUES(short_name), location = VALUES(location),
       country_name = VALUES(country_name), country_code = VALUES(country_code)`,
    [
      session.circuit_key,
      session.circuit_short_name || session.location || null,
      session.location || null,
      session.country_name || null,
      session.country_code || null,
    ]
  );

  await query(
    `INSERT INTO meetings (meeting_key, circuit_key, year, country_name, date_start)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE country_name = VALUES(country_name),
       date_start = LEAST(date_start, VALUES(date_start))`,
    [session.meeting_key, session.circuit_key, year, session.country_name || null, dateStart]
  );

  await query(
    `INSERT INTO sessions (session_key, meeting_key, circuit_key, session_type, session_name, date_start, date_end, year)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE session_type = VALUES(session_type), session_name = VALUES(session_name),
       date_start = VALUES(date_start), date_end = VALUES(date_end)`,
    [
      session.session_key,
      session.meeting_key,
      session.circuit_key,
      session.session_type,
      session.session_name,
      dateStart,
      dateEnd,
      year,
    ]
  );

  return year;
}

async function upsertDrivers(driversRaw, year) {
  for (const d of driversRaw) {
    await query(
      `INSERT INTO drivers (driver_number, year, first_name, last_name, team_name)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE first_name = VALUES(first_name), last_name = VALUES(last_name),
         team_name = VALUES(team_name)`,
      [d.driver_number, year, d.first_name || null, d.last_name || null, d.team_name || null]
    );
  }
}

// Fetch + save the classification results (and driver list) for one session.
// Returns the number of result rows saved.
export async function saveSessionResults(session, year) {
  const [results, driversRaw] = await Promise.all([
    fetchSessionResults(session.session_key),
    fetchDrivers(session.session_key),
  ]);

  await upsertDrivers(driversRaw, year);

  let saved = 0;
  for (const r of results) {
    if (r.position == null) continue;

    let duration = null, q1 = null, q2 = null, q3 = null;
    if (Array.isArray(r.duration)) {
      q1 = r.duration[0] ?? null;
      q2 = r.duration[1] ?? null;
      q3 = r.duration[2] ?? null;
    } else if (r.duration != null) {
      duration = r.duration;
    }

    await query(
      `INSERT INTO session_results
         (session_key, driver_number, year, position, duration_seconds, q1_seconds, q2_seconds, q3_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE position = VALUES(position), duration_seconds = VALUES(duration_seconds),
         q1_seconds = VALUES(q1_seconds), q2_seconds = VALUES(q2_seconds), q3_seconds = VALUES(q3_seconds)`,
      [session.session_key, r.driver_number, year, r.position, duration, q1, q2, q3]
    );
    saved++;
  }
  return saved;
}

// Fetch + save a championship-standings snapshot "as of" a race session.
// Returns the number of standings rows saved.
export async function saveStandings(session, year) {
  const [standings, driversRaw] = await Promise.all([
    fetchChampionshipStandings(session.session_key),
    fetchDrivers(session.session_key),
  ]);

  await upsertDrivers(driversRaw, year);

  let saved = 0;
  for (const s of standings) {
    await query(
      `INSERT INTO standings (session_key, driver_number, year, position, points)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE position = VALUES(position), points = VALUES(points)`,
      [session.session_key, s.driver_number, year, s.position_current, s.points_current]
    );
    saved++;
  }
  return saved;
}

export async function hasSessionResults(sessionKey) {
  const rows = await query('SELECT 1 FROM session_results WHERE session_key = ? LIMIT 1', [sessionKey]);
  return rows.length > 0;
}

export async function hasStandings(sessionKey) {
  const rows = await query('SELECT 1 FROM standings WHERE session_key = ? LIMIT 1', [sessionKey]);
  return rows.length > 0;
}

// Fetch + save all completed sessions for a specific meeting from OpenF1.
// onProgress(msg) is called with colon-delimited status lines for SSE streaming.
export async function importMeeting(meetingKey, onProgress = null) {
  const log = msg => { if (onProgress) onProgress(msg); };

  const sessions = await fetchSessions({ meetingKey });
  if (!sessions || sessions.length === 0) {
    throw new Error(`No sessions found on OpenF1 for meeting_key ${meetingKey}`);
  }

  sessions.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));

  const now = new Date();
  let saved = 0;

  for (const session of sessions) {
    const year = await upsertSession(session);
    const completed = new Date(session.date_end) < now;

    if (!completed) {
      log(`SKIP:${session.session_name}:not yet completed`);
      continue;
    }

    if (await hasSessionResults(session.session_key)) {
      log(`SKIP:${session.session_name}:already saved`);
      continue;
    }

    try {
      const count = await saveSessionResults(session, year);
      if (count > 0) {
        saved++;
        log(`SAVED:${session.session_name}:${count} results`);
        if (session.session_type === 'Race') {
          const standingsCount = await saveStandings(session, year);
          log(`STANDINGS:${session.session_name}:${standingsCount} drivers`);
        }
      } else {
        log(`EMPTY:${session.session_name}:no results available yet`);
      }
    } catch (e) {
      log(`ERROR:${session.session_name}:${e.message}`);
    }
  }

  return saved;
}
