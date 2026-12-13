// src/server.js
// Express API server wrapping the F1 bot functionality for the Vue frontend.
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
import { generatePredictions, modelName } from './predictor.js';
import { runImport } from './importHelpers.js';
import { savePrediction, getPredictions, lockPicks, lockSprintPick, getScoredPicks, PickError } from './picks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';

const app = express();

if (!isProd) {
  app.use(cors({ origin: 'http://localhost:5173' }));
}

app.use(express.json());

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
// POST /api/predict  { meetingKey? }  — generates and saves a prediction
// ---------------------------------------------------------------------------
app.post('/api/predict', async (req, res) => {
  try {
    const meetingKey = req.body?.meetingKey ? Number(req.body.meetingKey) : null;
    const data = await collectRaceWeekendData(meetingKey);
    const predictions = await generatePredictions(data);
    const predictionId = await savePrediction(data.weekend.meetingKey, predictions, modelName());
    res.json({ weekend: data.weekend, predictions, predictionId });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---------------------------------------------------------------------------
// Saved predictions and locked-in picks
// ---------------------------------------------------------------------------
app.get('/api/predictions', async (req, res) => {
  try {
    res.json(await getPredictions(Number(req.query.meetingKey)));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/picks', async (req, res) => {
  try {
    res.json(await lockPicks(Number(req.body?.predictionId)));
  } catch (e) {
    res.status(e instanceof PickError ? 400 : 500).json({ error: e.message });
  }
});

app.post('/api/picks/sprint', async (req, res) => {
  try {
    res.json(await lockSprintPick(Number(req.body?.meetingKey), req.body?.team));
  } catch (e) {
    res.status(e instanceof PickError ? 400 : 500).json({ error: e.message });
  }
});

app.get('/api/picks', async (req, res) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    res.json(await getScoredPicks(year));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---------------------------------------------------------------------------
// Imports from OpenF1 — progress is streamed as Server-Sent Events
// ---------------------------------------------------------------------------
async function streamImport(res, options) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  try {
    const saved = await runImport(options, send);
    send({ type: 'done', saved });
  } catch (e) {
    send({ type: 'error', session: 'import', detail: e.message });
  } finally {
    res.end();
  }
}

app.post('/api/import/sync', (req, res) =>
  streamImport(res, { mode: 'sync' }));

app.post('/api/import/meeting/:meetingKey', (req, res) =>
  streamImport(res, { mode: 'meeting', meetingKey: Number(req.params.meetingKey) }));

app.post('/api/import/season/:year', (req, res) =>
  streamImport(res, { mode: 'season', year: Number(req.params.year) }));

// ---------------------------------------------------------------------------
// Serve built Vue app in production
// ---------------------------------------------------------------------------
if (isProd) {
  const distPath = path.join(__dirname, '../frontend/dist');
  app.use(express.static(distPath));
  app.get('/{*splat}', (_, res) => res.sendFile(path.join(distPath, 'index.html')));
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
const PORT = process.env.PORT || 3001;
// There is no login, so only this machine can connect unless BIND_HOST says otherwise.
const BIND_HOST = process.env.BIND_HOST || '127.0.0.1';
app.listen(PORT, BIND_HOST, () => {
  console.log(`🏎️  F1 API server running on http://localhost:${PORT}`);
});
