// src/picks.js
// Saved predictions, the locked-in picks for each weekend, and how those picks
// scored against the imported results.

import { query } from './db.js';
import { fromMysqlDateTime, nowMysqlDateTime } from './dateUtils.js';
import { matchDriver, scoreRace, scoreSprint } from './scoring.js';

export class PickError extends Error {}

// mysql2 returns JSON columns already parsed, but not on every server/driver combo.
const asArray = value => (typeof value === 'string' ? JSON.parse(value) : value);

const fullName = d => `${d.first_name || ''} ${d.last_name || ''}`.trim() || `#${d.driver_number}`;

function toPrediction(row) {
  return {
    id          : row.id,
    meetingKey  : row.meeting_key,
    model       : row.model,
    polePosition: row.pole_position,
    top10       : asArray(row.top10),
    fastestLap  : row.fastest_lap,
    sprintTeam  : row.sprint_team,
    reasoning   : row.reasoning,
    confidence  : row.confidence,
    createdAt   : fromMysqlDateTime(row.created_at).toISOString(),
  };
}

export async function savePrediction(meetingKey, predictions, model) {
  const result = await query(
    `INSERT INTO predictions
       (meeting_key, model, pole_position, top10, fastest_lap, sprint_team, reasoning, confidence, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      meetingKey,
      model,
      predictions.polePosition,
      JSON.stringify(predictions.top10),
      predictions.fastestLap,
      predictions.sprintTeam || null,
      predictions.reasoning || null,
      predictions.confidence || null,
      nowMysqlDateTime(),
    ]
  );
  return result.insertId;
}

export async function getPredictions(meetingKey) {
  const rows = await query(
    'SELECT * FROM predictions WHERE meeting_key = ? ORDER BY id DESC',
    [meetingKey]
  );
  const [pick] = await query('SELECT prediction_id FROM picks WHERE meeting_key = ?', [meetingKey]);
  const [meeting] = await query(
    `SELECT c.short_name, c.location, m.country_name, m.date_start
     FROM meetings m JOIN circuits c ON c.circuit_key = m.circuit_key
     WHERE m.meeting_key = ?`,
    [meetingKey]
  );

  return {
    weekend: meeting && {
      circuitName: meeting.short_name || meeting.location || 'Unknown Circuit',
      country    : meeting.country_name || 'Unknown',
      dateStart  : meeting.date_start,
    },
    sprint: await getSprintInfo(meetingKey),
    lockedPredictionId: pick?.prediction_id ?? null,
    predictions: rows.map(toPrediction),
  };
}

async function getDrivers(year) {
  return query('SELECT driver_number, first_name, last_name, team_name FROM drivers WHERE year = ?', [year]);
}

async function getSessionStart(meetingKey, sessionName) {
  const [session] = await query(
    'SELECT date_start FROM sessions WHERE meeting_key = ? AND session_name = ? LIMIT 1',
    [meetingKey, sessionName]
  );
  return session ? fromMysqlDateTime(session.date_start) : null;
}

export async function getTeams(year) {
  const rows = await query(
    'SELECT DISTINCT team_name FROM drivers WHERE year = ? AND team_name IS NOT NULL ORDER BY team_name',
    [year]
  );
  return rows.map(r => r.team_name);
}

// null unless this weekend has a sprint.
async function getSprintInfo(meetingKey) {
  const [sprint] = await query(
    "SELECT year FROM sessions WHERE meeting_key = ? AND session_name = 'Sprint' LIMIT 1",
    [meetingKey]
  );
  if (!sprint) return null;
  const [pick] = await query('SELECT team_name FROM sprint_picks WHERE meeting_key = ?', [meetingKey]);
  return { teams: await getTeams(sprint.year), lockedTeam: pick?.team_name ?? null };
}

// The sprint pick can be locked without any race picks. Once the sprint has
// started, an existing pick can't be swapped.
export async function lockSprintPick(meetingKey, team) {
  const sprint = await getSprintInfo(meetingKey);
  if (!sprint) throw new PickError('This weekend has no sprint race');
  if (!sprint.teams.includes(team)) throw new PickError(`Unknown team: ${team}`);

  const start = await getSessionStart(meetingKey, 'Sprint');
  if (sprint.lockedTeam && start && new Date() >= start) {
    throw new PickError('The sprint has started, so the sprint pick can no longer be changed');
  }

  await query(
    `INSERT INTO sprint_picks (meeting_key, team_name, locked_at) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE team_name = VALUES(team_name), locked_at = VALUES(locked_at)`,
    [meetingKey, team, nowMysqlDateTime()]
  );
  return { meetingKey, team };
}

// Lock a saved prediction in as the picks for its weekend, replacing any
// earlier lock. Once the race has started, an existing lock can't be swapped.
export async function lockPicks(predictionId) {
  const [row] = await query(
    `SELECT p.*, m.year FROM predictions p
     JOIN meetings m ON m.meeting_key = p.meeting_key
     WHERE p.id = ?`,
    [predictionId]
  );
  if (!row) throw new PickError(`No saved prediction with id ${predictionId}`);

  const raceStart = await getSessionStart(row.meeting_key, 'Race');
  const [existing] = await query('SELECT locked_at FROM picks WHERE meeting_key = ?', [row.meeting_key]);
  if (existing && raceStart && new Date() >= raceStart) {
    throw new PickError('The race has started, so the locked picks for this weekend can no longer be changed');
  }

  const prediction = toPrediction(row);
  const drivers = await getDrivers(row.year);
  const unknown = [];
  const resolve = name => {
    const number = matchDriver(name, drivers);
    if (number == null) unknown.push(name);
    return number;
  };

  const pole = resolve(prediction.polePosition);
  const top10 = prediction.top10.map(resolve);
  const fastest = resolve(prediction.fastestLap);

  if (unknown.length) {
    throw new PickError(`Can't match these names to a ${row.year} driver: ${[...new Set(unknown)].join(', ')}. Generate another prediction.`);
  }
  if (new Set(top10).size !== top10.length) {
    throw new PickError('This prediction lists a driver twice in the top 10. Generate another prediction.');
  }

  await query(
    `INSERT INTO picks
       (meeting_key, prediction_id, pole_driver, top10_drivers, fastest_lap_driver, locked_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE prediction_id = VALUES(prediction_id), pole_driver = VALUES(pole_driver),
       top10_drivers = VALUES(top10_drivers), fastest_lap_driver = VALUES(fastest_lap_driver),
       locked_at = VALUES(locked_at)`,
    [row.meeting_key, predictionId, pole, JSON.stringify(top10), fastest, nowMysqlDateTime()]
  );

  // Take the prediction's sprint team too, unless one has already been chosen.
  const sprint = await getSprintInfo(row.meeting_key);
  if (sprint && !sprint.lockedTeam && sprint.teams.includes(prediction.sprintTeam)) {
    await lockSprintPick(row.meeting_key, prediction.sprintTeam);
  }

  return { meetingKey: row.meeting_key, predictionId };
}

// Actual results for one weekend. Only the main qualifying and race count —
// sprint sessions share the same session_type, so match on session_name.
async function getActual(meetingKey) {
  const top10 = await query(
    `SELECT r.driver_number FROM sessions s
     JOIN session_results r ON r.session_key = s.session_key
     WHERE s.meeting_key = ? AND s.session_name = 'Race' AND r.position BETWEEN 1 AND 10
     ORDER BY r.position`,
    [meetingKey]
  );
  const [pole] = await query(
    `SELECT g.driver_number FROM sessions s
     JOIN starting_grid g ON g.session_key = s.session_key
     WHERE s.meeting_key = ? AND s.session_name = 'Qualifying' AND g.position = 1`,
    [meetingKey]
  );
  const [fastest] = await query(
    `SELECT f.driver_number FROM sessions s
     JOIN fastest_laps f ON f.session_key = s.session_key
     WHERE s.meeting_key = ? AND s.session_name = 'Race'`,
    [meetingKey]
  );

  return {
    pole      : pole?.driver_number ?? null,
    top10     : top10.map(r => r.driver_number),
    fastestLap: fastest?.driver_number ?? null,
  };
}

// Team with the most sprint points; a tie goes to the highest-placed finisher.
async function getSprintWinner(meetingKey) {
  const [winner] = await query(
    `SELECT t.team_name FROM sessions s
     JOIN sprint_teams t ON t.session_key = s.session_key
     WHERE s.meeting_key = ? AND s.session_name = 'Sprint'
     ORDER BY t.points DESC, t.best_position ASC
     LIMIT 1`,
    [meetingKey]
  );
  return winner?.team_name ?? null;
}

// Every weekend of a season with race or sprint picks, scored, plus the total.
// Picks locked after their race started are shown but left out of the total.
export async function getScoredPicks(year) {
  const rows = await query(
    `SELECT m.meeting_key, m.country_name, m.date_start, c.short_name AS circuit_name,
            k.pole_driver, k.top10_drivers, k.fastest_lap_driver, k.locked_at,
            sp.team_name AS sprint_pick, sp.locked_at AS sprint_locked_at
     FROM meetings m
     JOIN circuits c ON c.circuit_key = m.circuit_key
     LEFT JOIN picks k ON k.meeting_key = m.meeting_key
     LEFT JOIN sprint_picks sp ON sp.meeting_key = m.meeting_key
     WHERE m.year = ? AND (k.meeting_key IS NOT NULL OR sp.meeting_key IS NOT NULL)
     ORDER BY m.date_start`,
    [year]
  );
  const drivers = new Map((await getDrivers(year)).map(d => [d.driver_number, fullName(d)]));
  const name = number => (number == null ? null : drivers.get(number) || `#${number}`);
  const named = entry => ({ ...entry, pick: name(entry.pick), actual: name(entry.actual) });

  let total = 0;
  const weekends = [];
  for (const row of rows) {
    const key = row.meeting_key;
    let race = null;
    let sprint = null;

    if (row.locked_at) {
      const lockedAt = fromMysqlDateTime(row.locked_at);
      const raceStart = await getSessionStart(key, 'Race');
      const qualifyingStart = await getSessionStart(key, 'Qualifying');
      const score = scoreRace(
        { pole: row.pole_driver, top10: asArray(row.top10_drivers), fastestLap: row.fastest_lap_driver },
        await getActual(key),
        Boolean(qualifyingStart && lockedAt < qualifyingStart)
      );
      race = {
        ...score,
        late      : Boolean(raceStart && lockedAt >= raceStart),
        pole      : named(score.pole),
        fastestLap: named(score.fastestLap),
        top10     : score.top10.map(named),
      };
    }

    if (row.sprint_pick) {
      const sprintStart = await getSessionStart(key, 'Sprint');
      sprint = {
        ...scoreSprint(row.sprint_pick, await getSprintWinner(key)),
        late: Boolean(sprintStart && fromMysqlDateTime(row.sprint_locked_at) >= sprintStart),
      };
    }

    for (const part of [race, sprint]) {
      if (part && !part.late) total += part.points;
    }

    weekends.push({
      meetingKey : key,
      circuitName: row.circuit_name,
      countryName: row.country_name,
      dateStart  : row.date_start,
      points     : (race?.points ?? 0) + (sprint?.points ?? 0),
      complete   : (race?.complete ?? true) && sprint?.status !== 'pending',
      race,
      sprint,
    });
  }

  return { year, total, weekends };
}
