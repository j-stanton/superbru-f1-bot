# 🏎️ Superbru F1 Agent

An AI-powered bot that generates F1 predictions from race data in a MySQL database
(running in Docker) using an LLM via OpenRouter. You lock one prediction in as your
picks each weekend and see how they scored.

> **Unofficial hobby project.** Not affiliated with or endorsed by Superbru,
> OpenF1, OpenRouter or Formula 1. Predictions come from an LLM and are for fun —
> don't expect them to be good.

## How It Works

1. **Import** — scripts pull sessions, results, championship standings, starting
   grids and fastest laps from OpenF1 into MySQL.
2. **Predict** — the app sends the weekend's data to an OpenRouter model and gets
   back pole position, top 10 and fastest lap. Every prediction is saved.
3. **Lock in** — choose one saved prediction as your picks for the weekend.
4. **Score** — once results are imported, *My Picks* compares them.

---

## Run with Docker

Fill in `.env` first (`cp .env.example .env`). This runs the dashboard on
http://localhost:3001 and syncs results every hour, using the MySQL already
listening on your machine's port 3306 (create its database as in *Setup* below):

```bash
docker compose up -d --build
```

No MySQL yet? This runs one too, with the tables already created:

```bash
docker compose -f compose.yaml -f compose.db.yaml up -d --build
```

Import a season, or generate a prediction from the command line:

```bash
docker compose run --rm app node scripts/importSeason.js 2026
```

```bash
docker compose run --rm app node index.js
```

Stop everything with `docker compose down`. Re-run with `--build` after changing
code. The `sync` service replaces the cron jobs described under *Usage*. On
Linux, a MySQL bound to `127.0.0.1` can't be reached from a container; use
`compose.db.yaml`.

---

## Setup

Requires Node 22.12+ and Docker.

### 1. Install dependencies

```bash
npm install
```

```bash
npm --prefix frontend install
```

### 2. Set up the database

Start MySQL in Docker if you don't have it already:

```bash
docker run -d --name mysql --restart unless-stopped -p 127.0.0.1:3306:3306 -e MYSQL_ROOT_PASSWORD=choose_a_root_password -v mysql_data:/var/lib/mysql mysql:8.4
```

Edit the app password in `db/setup.sql`, then create the database and tables. The
commands use the root password the container was started with:

```bash
docker exec -i mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot' < db/setup.sql
```

```bash
docker exec -i mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot superbru_f1' < db/schema.sql
```

`schema.sql` is safe to re-run; do so after updating to add any new tables.

### 3. Configure credentials

```bash
cp .env.example .env
```

Fill in your [OpenRouter](https://openrouter.ai) key and the database password.

### 4. Backfill the season

```bash
node scripts/importSeason.js 2026
```

Run it for earlier years too so circuit history has data. OpenF1 is rate limited,
so a full season takes several minutes.

---

## Usage

### Dashboard

```bash
npm run dev          # API on :3001 + Vite dev server on :5173
```

For a production-style run: `npm run build && npm run preview`.

The API has no login and only accepts connections from this machine. Setting
`BIND_HOST=0.0.0.0` opens it to your network, where anyone could use your
OpenRouter key through it.

- **Predict** — generate predictions, then **Lock in as my picks**. On sprint
  weekends there is also a sprint team pick that can be locked on its own. Picks
  can be swapped until their race starts; picks first locked after that are shown
  but not counted in the season total.
- **My Picks** — your picks next to the actual results. **Import results** fetches
  a weekend that hasn't been imported yet.
- **Import** — sync recent results, one weekend or a whole season, with progress.

### Scoring

Follows Superbru's F1 predictor rules (values are in `src/scoring.js`):

| Pick | Points |
|------|--------|
| Each picked driver who finishes in the top 10, any position | 1 |
| Exact position on the podium (bonus) | 1 |
| Exact position 4th–10th (bonus) | 0.5 |
| All three podium finishers, any order (bonus) | 2 |
| Pole: the driver who starts at the front of the grid | 1 |
| Fastest lap | 1 |
| Sprint: team scoring the most points (tie: highest finisher) | 3 |
| Early Bru Point: locked before qualifying and not changed after | 2 |

The early bonus is judged by when you locked picks **here**, not on Superbru.
Superbru's default picks for missed weekends are not implemented.

Penalties can change results, so the import keeps re-checking a weekend's race
and grid until the next race weekend starts.

### Command line

```bash
node index.js --dry-run              # generate and save a prediction
```

```bash
VERBOSE=true node index.js --dry-run # also print the data and LLM prompt
```

### Keeping the database up to date

After a practice session, qualifying or race wraps up:

```bash
node scripts/syncResults.js
```

To run it automatically, add it with `crontab -e`. Penalties can change results
midweek, so this also runs daily from Tuesday to Thursday:

```bash
0 * * * 5,6,0,1 cd /path/to/superbru-f1-bot && node scripts/syncResults.js >> /tmp/f1sync.log 2>&1
0 6 * * 2,3,4   cd /path/to/superbru-f1-bot && node scripts/syncResults.js >> /tmp/f1sync.log 2>&1
```

`npm run sync` and `npm run import-season -- <year>` are shortcuts.

---

## File Structure

```
superbru-f1-bot/
├── index.js                  # Command-line prediction run
├── db/
│   ├── setup.sql             # One-off: create database and user
│   └── schema.sql            # Table definitions
├── scripts/
│   ├── importSeason.js       # Backfill a season
│   └── syncResults.js        # Save what has finished recently
├── n8n/                      # n8n version of the import — not used yet
├── src/
│   ├── db.js                 # MySQL connection pool + query helper
│   ├── dateUtils.js          # UTC-safe MySQL <-> ISO timestamp conversion
│   ├── f1Data.js             # Reads race-weekend data for prediction runs
│   ├── openf1Client.js       # Rate-limited OpenF1 API client
│   ├── importHelpers.js      # The import pipeline
│   ├── predictor.js          # OpenRouter LLM prediction engine
│   ├── picks.js              # Saved predictions, locked picks, scored weekends
│   ├── scoring.js            # Name matching and points rules
│   └── server.js             # Express API used by the dashboard
├── frontend/                 # Vue 3 + Vite dashboard
└── .env.example              # Template for your local .env (never commit .env!)
```

---

## Troubleshooting

**"No race sessions found for `<year>` in the local database"**
→ Run `node scripts/importSeason.js <year>`.

**"Access denied for user ..."**
→ Check `DB_USER` / `DB_PASSWORD` / `DB_NAME` in `.env` match `db/setup.sql`.

**"OpenRouter API error" or "Empty response from LLM"**
→ Check your key and credits. Free models vary a lot; try again or set a specific
model.

**Predictions are missing practice/qualifying/historical data**
→ Run a sync, or import earlier seasons for circuit history.

---

## OpenRouter Models

Set `OPENROUTER_MODEL` in `.env` to any model id from
[openrouter.ai/models](https://openrouter.ai/models). The default is
`google/gemini-2.5-flash`, which is cheap and fast. A larger model may give
better predictions at higher cost. Free models work but can be slow.

---

## License

[MIT](LICENSE). Race data comes from the [OpenF1](https://openf1.org) API.
