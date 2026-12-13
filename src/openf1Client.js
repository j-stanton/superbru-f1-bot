// src/openf1Client.js
// Thin, rate-limited client for the raw OpenF1 API endpoints.
// Used ONLY by the import/sync scripts — the prediction-time read path
// (src/f1Data.js) queries MySQL instead and never touches the network.

const OPENF1_BASE = 'https://api.openf1.org/v1';

// ---------------------------------------------------------------------------
// RATE-LIMIT SAFE FETCH — 600ms minimum gap, retries on 429
// ---------------------------------------------------------------------------
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let lastRequestTime = 0;
const MIN_GAP_MS = 600;

async function ofetch(path, attempts = 6) {
  for (let attempt = 1; ; attempt++) {
    const gap = Date.now() - lastRequestTime;
    if (gap < MIN_GAP_MS) await delay(MIN_GAP_MS - gap);
    lastRequestTime = Date.now();

    try {
      const res = await fetch(`${OPENF1_BASE}${path}`);
      if (res.status === 404) return [];  // OpenF1's "No results found"
      if (res.status === 429 && attempt < attempts) {
        const wait = attempt * 3000;
        console.warn(`   ⏳ Rate limited — waiting ${wait / 1000}s (retry ${attempt}/${attempts - 1})...`);
        await delay(wait);
        continue;
      }
      if (!res.ok) throw new Error(`OpenF1 ${path} → HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (attempt >= attempts) throw e;
      await delay(1000 * attempt);
    }
  }
}

export async function fetchSessions({ year, sessionType, meetingKey, circuitKey } = {}) {
  const params = new URLSearchParams();
  if (year) params.set('year', year);
  if (sessionType) params.set('session_type', sessionType);
  if (meetingKey) params.set('meeting_key', meetingKey);
  if (circuitKey) params.set('circuit_key', circuitKey);
  const qs = params.toString();
  return (await ofetch(`/sessions${qs ? `?${qs}` : ''}`)) || [];
}

export async function fetchDrivers(sessionKey) {
  return (await ofetch(`/drivers?session_key=${sessionKey}`)) || [];
}

export async function fetchSessionResults(sessionKey) {
  return (await ofetch(`/session_result?session_key=${sessionKey}`)) || [];
}

export async function fetchChampionshipStandings(sessionKey) {
  return (await ofetch(`/championship_drivers?session_key=${sessionKey}`)) || [];
}

export async function fetchStartingGrid(qualifyingSessionKey) {
  return (await ofetch(`/starting_grid?session_key=${qualifyingSessionKey}`)) || [];
}

export async function fetchLaps(sessionKey) {
  return (await ofetch(`/laps?session_key=${sessionKey}`)) || [];
}
