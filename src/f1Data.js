// src/f1Data.js
// Fetches all F1 data exclusively from the OpenF1 API (https://api.openf1.org)

const OPENF1_BASE = 'https://api.openf1.org/v1';

// ---------------------------------------------------------------------------
// RATE-LIMIT SAFE FETCH — 600ms minimum gap, retries on 429
// ---------------------------------------------------------------------------
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let lastRequestTime = 0;
const MIN_GAP_MS = 600;

async function ofetch(path, retries = 3) {
  const now = Date.now();
  const gap = now - lastRequestTime;
  if (gap < MIN_GAP_MS) await delay(MIN_GAP_MS - gap);
  lastRequestTime = Date.now();

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${OPENF1_BASE}${path}`);
      if (res.status === 429) {
        const wait = attempt * 2000;
        console.warn(`   ⏳ Rate limited — waiting ${wait / 1000}s (retry ${attempt}/${retries})...`);
        await delay(wait);
        lastRequestTime = Date.now();
        continue;
      }
      if (!res.ok) throw new Error(`OpenF1 ${path} → HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (attempt === retries) throw e;
      await delay(1000 * attempt);
      lastRequestTime = Date.now();
    }
  }
}

// ---------------------------------------------------------------------------
// DRIVERS — number → info map for a session
// ---------------------------------------------------------------------------
async function getDriverMap(sessionKey) {
  try {
    const drivers = await ofetch(`/drivers?session_key=${sessionKey}`);
    const map = {};
    drivers.forEach(d => { map[d.driver_number] = d; });
    return map;
  } catch (e) {
    console.warn('   Could not fetch driver list:', e.message);
    return {};
  }
}

function formatTime(seconds) {
  if (!seconds) return 'N/A';
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toFixed(3).padStart(6, '0');
  return `${m}:${s}`;
}

// ---------------------------------------------------------------------------
// RANKED RESULTS — uses /session_result (works for race, qualifying, practice)
// ---------------------------------------------------------------------------
async function getRankedResults(sessionKey, sessionName = '') {
  const [results, driverMap] = await Promise.all([
    ofetch(`/session_result?session_key=${sessionKey}`),
    getDriverMap(sessionKey),
  ]);

  return results
    .filter(r => r.position != null)
    .sort((a, b) => a.position - b.position)
    .map(r => {
      const d = driverMap[r.driver_number] || {};
      // qualifying duration is [Q1, Q2, Q3] array; pick the deepest non-null round
      let lapTime = 'N/A';
      if (Array.isArray(r.duration)) {
        const best = [...r.duration].reverse().find(Boolean);
        lapTime = best ? formatTime(best) : 'N/A';
      } else if (r.duration) {
        lapTime = formatTime(r.duration);
      }
      return {
        position    : r.position,
        driverNumber: r.driver_number,
        driverName  : `${d.first_name || ''} ${d.last_name || ''}`.trim() || `#${r.driver_number}`,
        teamName    : d.team_name || 'Unknown',
        lapTime,
        sessionName,
      };
    });
}

// ---------------------------------------------------------------------------
// CURRENT RACE WEEKEND
// ---------------------------------------------------------------------------
export async function getCurrentRaceWeekend() {
  const year = new Date().getFullYear();
  const now  = new Date();

  const sessions = await ofetch(`/sessions?year=${year}&session_type=Race`);
  if (!sessions || sessions.length === 0) {
    throw new Error('No race sessions found for current year via OpenF1');
  }

  sessions.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));

  const upcoming = sessions.filter(s => new Date(s.date_start) > now);
  const target   = upcoming.length > 0 ? upcoming[0] : sessions[sessions.length - 1];

  return {
    circuitName : target.circuit_short_name || target.location || 'Unknown Circuit',
    circuitKey  : target.circuit_key,
    country     : target.country_name || target.country_code || 'Unknown',
    meetingKey  : target.meeting_key,
    sessionKey  : target.session_key,
    dateStart   : target.date_start,
    year,
  };
}

// ---------------------------------------------------------------------------
// WEEKEND SESSIONS — practice + qualifying for this meeting
// ---------------------------------------------------------------------------
async function getWeekendSessions(meetingKey) {
  if (!meetingKey) return { practice: [], qualifying: null };

  try {
    const sessions = await ofetch(`/sessions?meeting_key=${meetingKey}`);
    const now = new Date();
    const completed = sessions.filter(s => new Date(s.date_end) < now);

    const practiceSessions = completed
      .filter(s => s.session_type === 'Practice')
      .sort((a, b) => new Date(a.date_start) - new Date(b.date_start));

    const qualifyingSession = completed
      .filter(s => s.session_type === 'Qualifying')
      .sort((a, b) => new Date(b.date_start) - new Date(a.date_start))[0] || null;

    const practice = [];
    for (const s of practiceSessions) {
      try {
        const ranked = await getRankedResults(s.session_key, s.session_name);
        if (ranked.length > 0) practice.push({ sessionName: s.session_name, drivers: ranked });
      } catch (e) {
        console.warn(`   Skipping ${s.session_name}:`, e.message);
      }
    }

    let qualifying = null;
    if (qualifyingSession) {
      try {
        const ranked = await getRankedResults(qualifyingSession.session_key, qualifyingSession.session_name);
        if (ranked.length > 0) qualifying = { sessionName: qualifyingSession.session_name, drivers: ranked };
      } catch (e) {
        console.warn('   Skipping qualifying:', e.message);
      }
    }

    return { practice, qualifying };
  } catch (e) {
    console.warn('   Could not fetch weekend sessions:', e.message);
    return { practice: [], qualifying: null };
  }
}

// ---------------------------------------------------------------------------
// HISTORICAL RACE RESULTS — last 2 available years at this circuit
// ---------------------------------------------------------------------------
async function getHistoricalRaces(circuitKey, currentYear) {
  const results = [];
  const yearsToCheck = [currentYear - 1, currentYear - 2].filter(y => y >= 2023);

  for (const year of yearsToCheck) {
    try {
      const sessions = await ofetch(`/sessions?year=${year}&circuit_key=${circuitKey}&session_type=Race`);
      if (!sessions || sessions.length === 0) continue;

      const session = sessions[0];
      const ranked  = await getRankedResults(session.session_key);
      const top10   = ranked.slice(0, 10);

      if (top10.length > 0) {
        results.push({
          year,
          circuitName: session.circuit_short_name || String(circuitKey),
          top10,
        });
      }
    } catch (e) {
      console.warn(`   Skipping historical ${year} at circuit ${circuitKey}:`, e.message);
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// RECENT RACES — last N completed races this season, excluding current weekend
// ---------------------------------------------------------------------------
async function getRecentRaces(currentMeetingKey, year, count = 3) {
  try {
    const sessions = await ofetch(`/sessions?year=${year}&session_type=Race`);
    if (!sessions || sessions.length === 0) return [];

    const now  = new Date();
    const past = sessions
      .filter(s => new Date(s.date_end) < now && s.meeting_key !== currentMeetingKey)
      .sort((a, b) => new Date(b.date_end) - new Date(a.date_end))
      .slice(0, count);

    const results = [];
    for (const session of past) {
      try {
        const ranked = await getRankedResults(session.session_key);
        const top10 = ranked.slice(0, 10);
        if (top10.length > 0) {
          results.push({
            raceName   : `${session.country_name || ''} GP`.trim(),
            circuitName: session.circuit_short_name || session.location,
            date       : session.date_start.slice(0, 10),
            top10,
          });
        }
      } catch (e) {
        console.warn(`   Skipping ${session.country_name} GP:`, e.message);
      }
    }

    return results;
  } catch (e) {
    console.warn('   Could not fetch recent races:', e.message);
    return [];
  }
}

// ---------------------------------------------------------------------------
// DRIVER STANDINGS — from /championship_drivers on the latest completed race
// ---------------------------------------------------------------------------
async function getDriverStandings(year) {
  try {
    const sessions = await ofetch(`/sessions?year=${year}&session_type=Race`);
    if (!sessions || sessions.length === 0) return [];

    const now  = new Date();
    const past = sessions
      .filter(s => new Date(s.date_end) < now)
      .sort((a, b) => new Date(b.date_end) - new Date(a.date_end));

    if (past.length === 0) return [];

    const latestSessionKey = past[0].session_key;
    const [standings, driverMap] = await Promise.all([
      ofetch(`/championship_drivers?session_key=${latestSessionKey}`),
      getDriverMap(latestSessionKey),
    ]);

    return standings
      .sort((a, b) => a.position_current - b.position_current)
      .map(s => {
        const d = driverMap[s.driver_number] || {};
        return {
          position  : s.position_current,
          driverName: `${d.first_name || ''} ${d.last_name || ''}`.trim() || `#${s.driver_number}`,
          teamName  : d.team_name || 'Unknown',
          points    : s.points_current,
        };
      });
  } catch (e) {
    console.warn('   Could not fetch standings:', e.message);
    return [];
  }
}

// ---------------------------------------------------------------------------
// MASTER COLLECTOR
// ---------------------------------------------------------------------------
export async function collectRaceWeekendData() {
  console.log('🏎️  Fetching F1 data from OpenF1...');

  const weekend = await getCurrentRaceWeekend();
  console.log(`   📍 Next race: ${weekend.circuitName}, ${weekend.country} (${weekend.dateStart.slice(0, 10)})`);
  console.log('   ⏱️  Fetching sequentially to respect API rate limits...');

  const { practice: allPracticeSessions, qualifying: qualifyingResult } = await getWeekendSessions(weekend.meetingKey);
  const historicalRaces = await getHistoricalRaces(weekend.circuitKey, weekend.year);
  const recentRaces     = await getRecentRaces(weekend.meetingKey, weekend.year, 3);
  const standings       = await getDriverStandings(weekend.year);

  if (allPracticeSessions.length > 0) {
    console.log(`   ✅ Practice sessions: ${allPracticeSessions.map(s => s.sessionName).join(', ')}`);
  } else {
    console.log('   ⚠️  No practice data yet for this weekend');
  }
  console.log(`   ✅ Qualifying: ${qualifyingResult ? qualifyingResult.sessionName : 'not yet available'}`);
  console.log(`   ✅ Historical races at this circuit: ${historicalRaces.length} year(s)`);
  console.log(`   ✅ Recent races: ${recentRaces.length} found`);
  console.log(`   ✅ Season standings: ${standings.length} drivers`);

  return { weekend, allPracticeSessions, qualifyingResult, historicalRaces, recentRaces, standings };
}