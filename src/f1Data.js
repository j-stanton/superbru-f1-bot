// src/f1Data.js
// Reads F1 data from the local MySQL store instead of calling OpenF1 live.
// The store is populated by scripts/importSeason.js (backfill) and
// scripts/syncResults.js (run after sessions complete).

import { query } from './db.js';
import { fromMysqlDateTime } from './dateUtils.js';
import { getTeams } from './picks.js';

function formatTime(seconds) {
  if (seconds == null) return 'N/A';
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toFixed(3).padStart(6, '0');
  return `${m}:${s}`;
}

// ---------------------------------------------------------------------------
// RANKED RESULTS — joins session_results + drivers for one session
// ---------------------------------------------------------------------------
async function getRankedResults(sessionKey) {
  const rows = await query(
    `SELECT sr.position, sr.driver_number, sr.duration_seconds, sr.q1_seconds, sr.q2_seconds, sr.q3_seconds,
            s.session_name, d.first_name, d.last_name, d.team_name
     FROM session_results sr
     JOIN sessions s ON s.session_key = sr.session_key
     LEFT JOIN drivers d ON d.driver_number = sr.driver_number AND d.year = sr.year
     WHERE sr.session_key = ?
     ORDER BY sr.position ASC`,
    [sessionKey]
  );

  return rows.map(r => {
    // qualifying stores Q1/Q2/Q3 separately; pick the deepest non-null round
    let lapTime = 'N/A';
    if (r.q1_seconds != null || r.q2_seconds != null || r.q3_seconds != null) {
      const best = [r.q3_seconds, r.q2_seconds, r.q1_seconds].find(v => v != null);
      lapTime = best != null ? formatTime(Number(best)) : 'N/A';
    } else if (r.duration_seconds != null) {
      lapTime = formatTime(Number(r.duration_seconds));
    }

    return {
      position    : r.position,
      driverNumber: r.driver_number,
      driverName  : `${r.first_name || ''} ${r.last_name || ''}`.trim() || `#${r.driver_number}`,
      teamName    : r.team_name || 'Unknown',
      lapTime,
      sessionName : r.session_name,
    };
  });
}

// ---------------------------------------------------------------------------
// CURRENT RACE WEEKEND
// ---------------------------------------------------------------------------
export async function getCurrentRaceWeekend() {
  const year = new Date().getFullYear();
  const now  = new Date();

  const sessions = await query(
    `SELECT s.session_key, s.meeting_key, s.circuit_key, s.date_start,
            c.short_name AS circuit_name, c.location, c.country_name
     FROM sessions s
     JOIN circuits c ON c.circuit_key = s.circuit_key
     WHERE s.session_name = 'Race' AND s.year = ?
     ORDER BY s.date_start ASC`,
    [year]
  );

  if (!sessions || sessions.length === 0) {
    throw new Error(`No race sessions found for ${year} in the local database — run "node scripts/importSeason.js ${year}" first`);
  }

  const upcoming = sessions.filter(s => fromMysqlDateTime(s.date_start) > now);
  const target   = upcoming.length > 0 ? upcoming[0] : sessions[sessions.length - 1];

  return {
    circuitName : target.circuit_name || target.location || 'Unknown Circuit',
    circuitKey  : target.circuit_key,
    country     : target.country_name || 'Unknown',
    meetingKey  : target.meeting_key,
    sessionKey  : target.session_key,
    dateStart   : target.date_start,
    year,
  };
}

// ---------------------------------------------------------------------------
// RACE WEEKEND BY MEETING KEY — for selecting a specific past/future weekend
// ---------------------------------------------------------------------------
async function getRaceWeekendByKey(meetingKey) {
  const rows = await query(
    `SELECT s.session_key, s.meeting_key, s.circuit_key, s.date_start, s.year,
            c.short_name AS circuit_name, c.location, c.country_name
     FROM sessions s
     JOIN circuits c ON c.circuit_key = s.circuit_key
     WHERE s.session_name = 'Race' AND s.meeting_key = ?
     LIMIT 1`,
    [meetingKey]
  );

  if (!rows || rows.length === 0) {
    throw new Error(`No Race session found for meeting_key ${meetingKey}`);
  }

  const target = rows[0];
  return {
    circuitName : target.circuit_name || target.location || 'Unknown Circuit',
    circuitKey  : target.circuit_key,
    country     : target.country_name || 'Unknown',
    meetingKey  : target.meeting_key,
    sessionKey  : target.session_key,
    dateStart   : target.date_start,
    year        : target.year,
  };
}

// ---------------------------------------------------------------------------
// ALL RACE WEEKENDS FOR A YEAR — for the frontend weekend selector
// ---------------------------------------------------------------------------
export async function getRaceWeekends(year) {
  const rows = await query(
    `SELECT m.meeting_key, m.circuit_key, m.country_name, m.date_start,
            c.short_name AS circuit_name, c.location,
            COUNT(sr.session_key) AS sessions_with_results
     FROM meetings m
     JOIN circuits c ON c.circuit_key = m.circuit_key
     LEFT JOIN sessions s ON s.meeting_key = m.meeting_key
     LEFT JOIN session_results sr ON sr.session_key = s.session_key
     WHERE m.year = ?
     GROUP BY m.meeting_key, m.circuit_key, m.country_name, m.date_start,
              c.short_name, c.location
     ORDER BY m.date_start ASC`,
    [year]
  );

  return rows.map(r => ({
    meetingKey  : r.meeting_key,
    circuitKey  : r.circuit_key,
    countryName : r.country_name,
    circuitName : r.circuit_name || r.location || 'Unknown Circuit',
    dateStart   : r.date_start,
    hasData     : Number(r.sessions_with_results) > 0,
  }));
}

// ---------------------------------------------------------------------------
// WEEKEND DETAIL — all sessions + results for the data browser
// ---------------------------------------------------------------------------
export async function getWeekendDetail(meetingKey) {
  const sessions = await query(
    `SELECT s.session_key, s.session_type, s.session_name, s.date_start, s.date_end
     FROM sessions s
     WHERE s.meeting_key = ?
     ORDER BY s.date_start ASC`,
    [meetingKey]
  );

  const result = [];
  for (const s of sessions) {
    const results = await getRankedResults(s.session_key);
    result.push({
      sessionKey  : s.session_key,
      sessionType : s.session_type,
      sessionName : s.session_name,
      dateStart   : s.date_start,
      dateEnd     : s.date_end,
      results,
    });
  }
  return result;
}

// ---------------------------------------------------------------------------
// WEEKEND SESSIONS — practice + qualifying for this meeting
// ---------------------------------------------------------------------------
async function getWeekendSessions(meetingKey) {
  if (!meetingKey) return { practice: [], qualifying: null };

  const now = new Date();
  const sessions = await query(
    `SELECT session_key, session_type, session_name, date_start, date_end
     FROM sessions
     WHERE meeting_key = ?
     ORDER BY date_start ASC`,
    [meetingKey]
  );

  const completed = sessions.filter(s => fromMysqlDateTime(s.date_end) < now);

  const practiceSessions = completed.filter(s => s.session_type === 'Practice');
  const qualifyingSession = completed
    .filter(s => s.session_type === 'Qualifying')
    .sort((a, b) => fromMysqlDateTime(b.date_start) - fromMysqlDateTime(a.date_start))[0] || null;

  const practice = [];
  for (const s of practiceSessions) {
    const ranked = await getRankedResults(s.session_key);
    if (ranked.length > 0) practice.push({ sessionName: s.session_name, drivers: ranked });
  }

  let qualifying = null;
  if (qualifyingSession) {
    const ranked = await getRankedResults(qualifyingSession.session_key);
    if (ranked.length > 0) qualifying = { sessionName: qualifyingSession.session_name, drivers: ranked };
  }

  return { practice, qualifying };
}

// ---------------------------------------------------------------------------
// HISTORICAL RACE RESULTS — last 2 available years at this circuit
// ---------------------------------------------------------------------------
async function getHistoricalRaces(circuitKey, currentYear) {
  const yearsToCheck = [currentYear - 1, currentYear - 2].filter(y => y >= 2023);
  if (yearsToCheck.length === 0) return [];

  const sessions = await query(
    `SELECT s.session_key, s.year, c.short_name AS circuit_name
     FROM sessions s
     JOIN circuits c ON c.circuit_key = s.circuit_key
     WHERE s.circuit_key = ? AND s.session_type = 'Race' AND s.year IN (?)
     ORDER BY s.year DESC`,
    [circuitKey, yearsToCheck]
  );

  const results = [];
  for (const session of sessions) {
    const ranked = await getRankedResults(session.session_key);
    const top10  = ranked.slice(0, 10);
    if (top10.length > 0) {
      results.push({ year: session.year, circuitName: session.circuit_name || String(circuitKey), top10 });
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// RECENT RACES — last N completed races this season, excluding current weekend
// ---------------------------------------------------------------------------
async function getRecentRaces(currentMeetingKey, year, count = 3) {
  const now = new Date();

  const sessions = await query(
    `SELECT s.session_key, s.date_start, s.date_end,
            c.short_name AS circuit_name, c.location, c.country_name
     FROM sessions s
     JOIN circuits c ON c.circuit_key = s.circuit_key
     WHERE s.session_type = 'Race' AND s.year = ? AND s.meeting_key != ?
     ORDER BY s.date_end DESC`,
    [year, currentMeetingKey]
  );

  const past = sessions.filter(s => fromMysqlDateTime(s.date_end) < now).slice(0, count);

  const results = [];
  for (const session of past) {
    const ranked = await getRankedResults(session.session_key);
    const top10  = ranked.slice(0, 10);
    if (top10.length > 0) {
      results.push({
        raceName   : `${session.country_name || ''} GP`.trim(),
        circuitName: session.circuit_name || session.location,
        date       : session.date_start.slice(0, 10),
        top10,
      });
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// DRIVER STANDINGS — latest saved snapshot for the season
// ---------------------------------------------------------------------------
export async function getDriverStandings(year) {
  const latest = await query(
    `SELECT st.session_key
     FROM standings st
     JOIN sessions s ON s.session_key = st.session_key
     WHERE s.year = ?
     ORDER BY s.date_end DESC
     LIMIT 1`,
    [year]
  );
  if (latest.length === 0) return [];

  const rows = await query(
    `SELECT st.position, st.points, st.driver_number, d.first_name, d.last_name, d.team_name
     FROM standings st
     LEFT JOIN drivers d ON d.driver_number = st.driver_number AND d.year = st.year
     WHERE st.session_key = ?
     ORDER BY st.position ASC`,
    [latest[0].session_key]
  );

  return rows.map(r => ({
    position  : r.position,
    driverName: `${r.first_name || ''} ${r.last_name || ''}`.trim() || `#${r.driver_number}`,
    teamName  : r.team_name || 'Unknown',
    points    : r.points,
  }));
}

// ---------------------------------------------------------------------------
// MASTER COLLECTOR — accepts optional meetingKey for historical weekends
// ---------------------------------------------------------------------------
export async function collectRaceWeekendData(meetingKey = null) {
  console.log('🏎️  Loading F1 data from the local database...');

  const weekend = meetingKey
    ? await getRaceWeekendByKey(meetingKey)
    : await getCurrentRaceWeekend();

  console.log(`   📍 Race: ${weekend.circuitName}, ${weekend.country} (${weekend.dateStart.slice(0, 10)})`);

  const { practice: allPracticeSessions, qualifying: qualifyingResult } = await getWeekendSessions(weekend.meetingKey);
  const historicalRaces = await getHistoricalRaces(weekend.circuitKey, weekend.year);
  const recentRaces     = await getRecentRaces(weekend.meetingKey, weekend.year, 3);
  const standings       = await getDriverStandings(weekend.year);

  if (allPracticeSessions.length > 0) {
    console.log(`   ✅ Practice sessions: ${allPracticeSessions.map(s => s.sessionName).join(', ')}`);
  } else {
    console.log('   ⚠️  No practice data saved yet for this weekend');
  }
  console.log(`   ✅ Qualifying: ${qualifyingResult ? qualifyingResult.sessionName : 'not yet available'}`);
  console.log(`   ✅ Historical races at this circuit: ${historicalRaces.length} year(s)`);
  console.log(`   ✅ Recent races: ${recentRaces.length} found`);
  console.log(`   ✅ Season standings: ${standings.length} drivers`);

  const sprint = await query(
    "SELECT 1 FROM sessions WHERE meeting_key = ? AND session_name = 'Sprint' LIMIT 1",
    [weekend.meetingKey]
  );
  const sprintTeams = sprint.length ? await getTeams(weekend.year) : null;

  return { weekend, allPracticeSessions, qualifyingResult, historicalRaces, recentRaces, standings, sprintTeams };
}
