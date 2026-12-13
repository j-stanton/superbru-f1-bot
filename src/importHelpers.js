// src/importHelpers.js
// The import pipeline: pulls sessions from OpenF1 into MySQL. Used by
// scripts/importSeason.js, scripts/syncResults.js and the dashboard's Import tab.

import { query } from './db.js';
import {
  fetchSessions, fetchDrivers, fetchSessionResults, fetchChampionshipStandings,
  fetchStartingGrid, fetchLaps,
} from './openf1Client.js';
import { toMysqlDateTime } from './dateUtils.js';

const sessionYear = session => session.year ?? new Date(session.date_start).getUTCFullYear();

// Upsert circuit + meeting + session rows for one raw OpenF1 session object.
async function upsertSession(session) {
  const year = sessionYear(session);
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
}

// Finished sessions with something not saved yet, or whose result can still
// change: penalties count until the next race weekend starts. 'sync' looks back
// 14 days; 'meeting' and 'season' cover what was asked for.
async function findMissing({ mode, meetingKey, year }) {
  const scope = {
    season : ['s.year = ?', [year]],
    meeting: ['s.meeting_key = ?', [meetingKey]],
    sync   : ['s.date_end > UTC_TIMESTAMP() - INTERVAL 14 DAY', []],
  }[mode];

  return query(
    `SELECT * FROM (
       SELECT s.session_key, s.session_type, s.session_name, s.year, s.date_start,
         EXISTS (SELECT 1 FROM session_results r WHERE r.session_key = s.session_key) AS has_results,
         EXISTS (SELECT 1 FROM standings t WHERE t.session_key = s.session_key) AS has_standings,
         EXISTS (SELECT 1 FROM fastest_laps f WHERE f.session_key = s.session_key) AS has_lap,
         EXISTS (SELECT 1 FROM starting_grid g WHERE g.session_key = s.session_key) AS has_grid,
         EXISTS (SELECT 1 FROM sprint_teams p WHERE p.session_key = s.session_key) AS has_teams,
         NOT EXISTS (SELECT 1 FROM sessions n WHERE n.meeting_key <> s.meeting_key
                     AND n.date_start > s.date_end AND n.date_start < UTC_TIMESTAMP()) AS may_change
       FROM sessions s
       WHERE s.date_end < UTC_TIMESTAMP() AND ${scope[0]}
     ) AS t
     WHERE NOT has_results
        OR (session_type = 'Race' AND (NOT has_standings OR NOT has_lap OR may_change))
        OR (session_name = 'Qualifying' AND (NOT has_grid OR may_change))
        OR (session_name = 'Sprint' AND NOT has_teams)
     ORDER BY date_start`,
    scope[1]
  );
}

async function saveDrivers(rows, year) {
  for (const d of rows) {
    await query(
      `INSERT INTO drivers (driver_number, year, first_name, last_name, team_name)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE first_name = COALESCE(VALUES(first_name), first_name),
         last_name = COALESCE(VALUES(last_name), last_name),
         team_name = COALESCE(VALUES(team_name), team_name)`,
      [d.driver_number, year, d.first_name || null, d.last_name || null, d.team_name || null]
    );
  }
}

async function saveResults({ session_key, year }, results) {
  // a disqualified driver drops out of the classification, so remove their old row
  await query(
    'DELETE FROM session_results WHERE session_key = ? AND driver_number NOT IN (?)',
    [session_key, results.map(r => r.driver_number)]
  );

  for (const r of results) {
    let duration = null, q1 = null, q2 = null, q3 = null;
    if (Array.isArray(r.duration)) {
      [q1 = null, q2 = null, q3 = null] = r.duration;
    } else if (r.duration != null) {
      duration = r.duration;
    }

    await query(
      `INSERT INTO session_results
         (session_key, driver_number, year, position, duration_seconds, q1_seconds, q2_seconds, q3_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE position = VALUES(position), duration_seconds = VALUES(duration_seconds),
         q1_seconds = VALUES(q1_seconds), q2_seconds = VALUES(q2_seconds), q3_seconds = VALUES(q3_seconds)`,
      [session_key, r.driver_number, year, r.position, duration, q1, q2, q3]
    );
  }
}

async function saveStandings({ session_key, year }, standings) {
  for (const s of standings) {
    await query(
      `INSERT INTO standings (session_key, driver_number, year, position, points)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE position = VALUES(position), points = VALUES(points)`,
      [session_key, s.driver_number, year, s.position_current, s.points_current]
    );
  }
}

async function saveGrid({ session_key, year }, grid) {
  for (const g of grid) {
    await query(
      `INSERT INTO starting_grid (session_key, driver_number, year, position)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE position = VALUES(position)`,
      [session_key, g.driver_number, year, g.position]
    );
  }
}

async function saveFastestLap({ session_key, year }, lap) {
  await query(
    `INSERT INTO fastest_laps (session_key, driver_number, year, lap_seconds)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE driver_number = VALUES(driver_number), lap_seconds = VALUES(lap_seconds)`,
    [session_key, lap.driver_number, year, lap.lap_duration]
  );
}

// Team totals for a sprint, using the line-up of the day so that a later driver
// swap can't move points. Returns the number of teams saved.
async function saveSprintTeams({ session_key }, results, driverRows) {
  const teamOf = new Map(driverRows.map(d => [d.driver_number, d.team_name]));
  const teams = new Map();
  for (const r of results) {
    const name = teamOf.get(r.driver_number);
    if (!name) continue;
    const team = teams.get(name) || { points: 0, best: r.position };
    team.points += r.points ?? Math.max(0, 9 - r.position);
    team.best = Math.min(team.best, r.position);
    teams.set(name, team);
  }

  for (const [name, team] of teams) {
    await query(
      `INSERT INTO sprint_teams (session_key, team_name, points, best_position)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE points = VALUES(points), best_position = VALUES(best_position)`,
      [session_key, name, team.points, team.best]
    );
  }
  return teams.size;
}

// Fetch and save everything for one finished session. Returns what was new, or
// null when OpenF1 has published nothing for it yet.
async function importSession(session) {
  const key = session.session_key;
  const driverRows = await fetchDrivers(key);
  if (!driverRows.length) return null;

  // unclassified drivers have no position, or a code such as 'RT'
  const classified = r => Number.isInteger(r.position);
  const results = (await fetchSessionResults(key)).filter(classified);
  const grid = session.session_name === 'Qualifying'
    ? (await fetchStartingGrid(key)).filter(classified)
    : [];
  const isRace = session.session_type === 'Race';  // includes sprints
  const standings = isRace ? await fetchChampionshipStandings(key) : [];
  const laps = isRace ? (await fetchLaps(key)).filter(l => l.lap_duration != null) : [];
  const fastest = laps.sort((a, b) => a.lap_duration - b.lap_duration)[0];

  // results and standings have a foreign key on drivers
  const known = new Set(driverRows.map(d => d.driver_number));
  const unlisted = [...results, ...standings].filter(r => !known.has(r.driver_number));
  await saveDrivers([...driverRows, ...unlisted.map(r => ({ driver_number: r.driver_number }))], session.year);

  const added = [];
  if (results.length) {
    await saveResults(session, results);
    if (!session.has_results) added.push(`${results.length} results`);
  }
  if (standings.length) {
    await saveStandings(session, standings);
    if (!session.has_standings) added.push('standings');
  }
  if (fastest) {
    await saveFastestLap(session, fastest);
    if (!session.has_lap) added.push('fastest lap');
  }
  if (grid.length) {
    await saveGrid(session, grid);
    if (!session.has_grid) added.push('starting grid');
  }
  if (session.session_name === 'Sprint' && results.length) {
    const teams = await saveSprintTeams(session, results, driverRows);
    if (teams && !session.has_teams) added.push('sprint team points');
  }

  return results.length ? added : null;
}

// Run one import. mode: 'sync' (the last 14 days), 'meeting' (with meetingKey)
// or 'season' (with year). onProgress receives { type, session, detail }.
// Returns the number of sessions that gained new data.
export async function runImport({ mode, meetingKey, year = new Date().getUTCFullYear() }, onProgress = () => {}) {
  const sessions = await fetchSessions(mode === 'meeting' ? { meetingKey } : { year });
  if (!sessions.length) {
    throw new Error(`No sessions found on OpenF1 for ${mode === 'meeting' ? `meeting ${meetingKey}` : year}`);
  }
  sessions.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));
  for (const session of sessions) await upsertSession(session);

  // cancelled sessions never get results, so they are not worth asking for
  const cancelled = new Set(sessions.filter(s => s.is_cancelled).map(s => s.session_key));
  const missing = (await findMissing({ mode, meetingKey, year })).filter(s => !cancelled.has(s.session_key));
  onProgress({
    type: 'info',
    session: 'import',
    detail: missing.length ? `${missing.length} session(s) to check` : 'Everything finished so far is already saved',
  });

  let saved = 0;
  for (const s of missing) {
    const session = `${s.session_name} (${s.date_start.slice(0, 10)})`;
    try {
      const added = await importSession(s);
      if (!added) {
        onProgress({ type: 'empty', session, detail: 'nothing published yet' });
      } else if (added.length) {
        saved++;
        onProgress({ type: 'saved', session, detail: added.join(', ') });
      } else {
        onProgress({ type: 'skip', session, detail: 'checked for changes' });
      }
    } catch (e) {
      onProgress({ type: 'error', session, detail: e.message });
    }
  }
  return saved;
}
