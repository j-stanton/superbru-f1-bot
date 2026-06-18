// src/server.js
// Express API server wrapping all F1 bot functionality for the Vue frontend.
// Long-running import operations stream progress via Server-Sent Events (SSE).

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import path from 'path';

import {
  getRaceWeekends,
  getWeekendDetail,
  getDriverStandings,
  collectRaceWeekendData,
} from './f1Data.js';
import { generatePredictions } from './predictor.js';
import { fetchSessions } from './openf1Client.js';
import {
  importMeeting,
  upsertSession,
  saveSessionResults,
  saveStandings,
  hasSessionResults,
} from './importHelpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';

const app = express();

if (!isProd) {
  app.use(cors({ origin: 'http://localhost:5173' }));
}

app.use(express.json());

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function sseSetup(res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  return (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
}

function parseProgress(msg) {
  const [type, session, detail] = msg.split(':');
  return { type: type.toLowerCase(), session, detail };
}

// ---------------------------------------------------------------------------
// GET /api/weekends?year=2025
// ---------------------------------------------------------------------------
app.get('/api/weekends', async (req, res) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const weekends = await getRaceWeekends(year);
    res.json(weekends);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---------------------------------------------------------------------------
// GET /api/weekend/:meetingKey
// ---------------------------------------------------------------------------
app.get('/api/weekend/:meetingKey', async (req, res) => {
  try {
    const meetingKey = Number(req.params.meetingKey);
    const detail = await getWeekendDetail(meetingKey);
    res.json(detail);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---------------------------------------------------------------------------
// GET /api/standings?year=2025
// ---------------------------------------------------------------------------
app.get('/api/standings', async (req, res) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const standings = await getDriverStandings(year);
    res.json(standings);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---------------------------------------------------------------------------
// POST /api/predict  { meetingKey? }
// ---------------------------------------------------------------------------
app.post('/api/predict', async (req, res) => {
  try {
    const meetingKey = req.body?.meetingKey ? Number(req.body.meetingKey) : null;
    const data = await collectRaceWeekendData(meetingKey);
    const predictions = await generatePredictions(data);
    res.json({ weekend: data.weekend, predictions });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---------------------------------------------------------------------------
// POST /api/import/meeting/:meetingKey  — SSE stream
// ---------------------------------------------------------------------------
app.post('/api/import/meeting/:meetingKey', async (req, res) => {
  const meetingKey = Number(req.params.meetingKey);
  const send = sseSetup(res);

  try {
    const saved = await importMeeting(meetingKey, (msg) => {
      send(parseProgress(msg));
    });
    send({ type: 'done', saved });
  } catch (e) {
    send({ type: 'error', session: 'import', detail: e.message });
  } finally {
    res.end();
  }
});

// ---------------------------------------------------------------------------
// POST /api/import/sync  — SSE stream: sync current race weekend from OpenF1
// ---------------------------------------------------------------------------
app.post('/api/import/sync', async (req, res) => {
  const send = sseSetup(res);

  try {
    const now = new Date();
    const year = now.getFullYear();

    const raceSessions = await fetchSessions({ year, sessionType: 'Race' });
    if (!raceSessions || raceSessions.length === 0) {
      send({ type: 'error', session: 'sync', detail: `No race sessions found for ${year} on OpenF1` });
      res.end();
      return;
    }

    raceSessions.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));
    const upcoming = raceSessions.filter(s => new Date(s.date_start) > now);
    const raceSession = upcoming.length > 0 ? upcoming[0] : raceSessions[raceSessions.length - 1];

    send({
      type: 'info',
      session: 'sync',
      detail: `Current weekend: ${raceSession.circuit_short_name || raceSession.location} (meeting ${raceSession.meeting_key})`,
    });

    const weekendSessions = await fetchSessions({ meetingKey: raceSession.meeting_key });
    weekendSessions.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));

    let saved = 0;
    for (const session of weekendSessions) {
      const sessionYear = await upsertSession(session);
      const completed = new Date(session.date_end) < now;
      if (!completed) {
        send({ type: 'skip', session: session.session_name, detail: 'not yet completed' });
        continue;
      }

      if (await hasSessionResults(session.session_key)) {
        send({ type: 'skip', session: session.session_name, detail: 'already saved' });
        continue;
      }

      try {
        const count = await saveSessionResults(session, sessionYear);
        if (count > 0) {
          saved++;
          send({ type: 'saved', session: session.session_name, detail: `${count} results` });
          if (session.session_type === 'Race') {
            const standingsCount = await saveStandings(session, sessionYear);
            send({ type: 'standings', session: session.session_name, detail: `${standingsCount} drivers` });
          }
        } else {
          send({ type: 'empty', session: session.session_name, detail: 'no results available yet' });
        }
      } catch (e) {
        send({ type: 'error', session: session.session_name, detail: e.message });
      }
    }

    send({ type: 'done', saved });
  } catch (e) {
    send({ type: 'error', session: 'sync', detail: e.message });
  } finally {
    res.end();
  }
});

// ---------------------------------------------------------------------------
// POST /api/import/season/:year  — SSE stream: full season backfill
// ---------------------------------------------------------------------------
app.post('/api/import/season/:year', async (req, res) => {
  const year = Number(req.params.year);
  const send = sseSetup(res);

  try {
    const now = new Date();
    const SESSION_TYPES = ['Practice', 'Qualifying', 'Race'];

    send({ type: 'info', session: 'import', detail: `Fetching all ${year} sessions from OpenF1...` });

    let sessions = [];
    for (const sessionType of SESSION_TYPES) {
      const batch = await fetchSessions({ year, sessionType });
      sessions.push(...batch);
    }
    sessions.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));

    send({ type: 'info', session: 'import', detail: `Found ${sessions.length} sessions` });

    let saved = 0;
    for (const session of sessions) {
      const sessionYear = await upsertSession(session);
      const completed = new Date(session.date_end) < now;
      if (!completed) continue;

      try {
        const count = await saveSessionResults(session, sessionYear);
        if (count > 0) {
          saved++;
          send({ type: 'saved', session: session.session_name, detail: `${count} results` });
        }
      } catch (e) {
        send({ type: 'error', session: session.session_name, detail: e.message });
      }

      if (session.session_type === 'Race') {
        try {
          const standingsCount = await saveStandings(session, sessionYear);
          if (standingsCount > 0) {
            send({ type: 'standings', session: session.session_name, detail: `${standingsCount} drivers` });
          }
        } catch (e) {
          send({ type: 'error', session: session.session_name, detail: `standings: ${e.message}` });
        }
      }
    }

    send({ type: 'done', saved });
  } catch (e) {
    send({ type: 'error', session: 'import', detail: e.message });
  } finally {
    res.end();
  }
});

// ---------------------------------------------------------------------------
// Serve built Vue app in production
// ---------------------------------------------------------------------------
if (isProd) {
  const distPath = path.join(__dirname, '../frontend/dist');
  app.use(express.static(distPath));
  app.get('*', (_, res) => res.sendFile(path.join(distPath, 'index.html')));
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🏎️  F1 API server running on http://localhost:${PORT}`);
});
