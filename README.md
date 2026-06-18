# 🏎️ Superbru F1 Agent

An AI-powered bot that generates F1 predictions using race data stored in a local
MySQL database and an LLM via OpenRouter.

## How It Works

1. **Reads F1 data from a local MySQL database** — race weekend, practice/qualifying
   results, historical results at the circuit, recent-form results, and championship
   standings. The database is kept up to date by separate import commands (see
   below) rather than by hitting the OpenF1 API live on every run, which makes
   prediction runs fast and reliable.

2. **AI Prediction** via OpenRouter LLM:
   - Sends all the gathered data to the model
   - Gets back: pole position, top 10, fastest lap

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Set up the database

Create the database, an app user, and load the schema (edit the password in
`db/setup.sql` first):

```bash
mysql -u root -p < db/setup.sql
```

This creates the tables described in `db/schema.sql`:
`circuits`, `meetings`, `sessions`, `drivers`, `session_results`, `standings`.

### 3. Configure credentials

Edit `.env`:
```
OPENROUTER_API_KEY=sk-or-xxxxxxxxxx
OPENROUTER_MODEL=google/gemini-flash-1.5

DB_HOST=localhost
DB_PORT=3306
DB_USER=superbru_f1
DB_PASSWORD=your_db_password
DB_NAME=superbru_f1
```

Get your OpenRouter key at: https://openrouter.ai

### 4. Backfill the season data

Run the once-off importer to pull everything completed so far this season from
OpenF1 into MySQL:

```bash
node scripts/importSeason.js 2026
```

You can also run it for previous years so circuit-history comparisons have data to
work with:

```bash
node scripts/importSeason.js 2025
node scripts/importSeason.js 2024
```

This is rate-limited by OpenF1 (one request every ~600ms with backoff on 429s), so
a full-season backfill can take a while — let it run to completion.

---

## Usage

### Generate predictions (reads only from the local database — no live API calls)
```bash
node index.js --dry-run
```

### Verbose mode (see all loaded data + the LLM prompt)
```bash
VERBOSE=true node index.js --dry-run
```

### Keeping the database up to date

After each practice session, qualifying, or the race itself wraps up, run:

```bash
node scripts/syncResults.js
```

It finds the current race weekend, saves results for any session that has ended but
isn't in the database yet, and — if a race just finished — also saves a championship
standings snapshot. It's idempotent, so running it again when there's nothing new is
a harmless no-op.

`npm run import-season -- <year>` and `npm run sync` are also available as shortcuts
for the two scripts above.

---

## Scheduling

### Mac/Linux (cron)
Sync after each session and generate predictions before the race, e.g.:
```bash
crontab -e
# Sync results every hour during a race weekend:
0 * * * 5,6,0 cd /path/to/superbru-f1-bot && node scripts/syncResults.js >> /tmp/f1sync.log 2>&1
# Generate predictions Saturday morning:
0 9 * * 6 cd /path/to/superbru-f1-bot && node index.js --dry-run >> /tmp/f1agent.log 2>&1
```

### Windows (Task Scheduler)
Create tasks that run `node scripts/syncResults.js` and `node index.js --dry-run` in
the project directory on the relevant days.

---

## File Structure

```
superbru-f1-bot/
├── index.js                  # Main runner — generates and displays predictions
├── db/
│   ├── schema.sql            # Table definitions
│   └── setup.sql             # One-off: create DB, user, load schema
├── scripts/
│   ├── importSeason.js       # Once-off / backfill importer (node scripts/importSeason.js [year])
│   └── syncResults.js        # Run after each session finishes — saves what's new
├── src/
│   ├── db.js                 # MySQL connection pool + query helper
│   ├── dateUtils.js          # UTC-safe MySQL <-> ISO timestamp conversion
│   ├── openf1Client.js       # Rate-limited OpenF1 API client (used by the import scripts only)
│   ├── importHelpers.js      # Shared upsert logic for the import scripts
│   ├── f1Data.js             # Reads race-weekend data from MySQL for prediction runs
│   └── predictor.js          # OpenRouter LLM prediction engine
├── .env                      # Your credentials (never commit this!)
└── package.json
```

---

## Troubleshooting

**"No race sessions found for `<year>` in the local database"**
→ Run `node scripts/importSeason.js <year>` first to backfill that season.

**"Access denied for user '...'@'localhost'"**
→ Check `DB_USER` / `DB_PASSWORD` / `DB_NAME` in `.env` match the user created by
`db/setup.sql`.

**"OpenRouter API error"**
→ Check your API key and that you have credits. Visit https://openrouter.ai/account.

**Predictions are missing practice/qualifying/historical data**
→ That data only appears once it's been saved. Run `node scripts/syncResults.js`
after each session completes, and `node scripts/importSeason.js <year>` for
previous seasons to populate circuit-history comparisons.

---

## OpenRouter Model Options

| Model | Speed | Cost | Quality |
|-------|-------|------|---------|
| `google/gemini-flash-1.5` | Fast | Very cheap | Great |
| `anthropic/claude-3-haiku` | Fast | Cheap | Excellent |
| `mistralai/mistral-small` | Fast | Cheap | Good |
| `anthropic/claude-3.5-sonnet` | Medium | Moderate | Best |

For F1 predictions, `gemini-flash-1.5` is the best value. The free tier
(`openrouter/free`) works but can be slow to respond.
