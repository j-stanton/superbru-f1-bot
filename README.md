# 🏎️ Superbru F1 Agent

An AI-powered bot that automatically generates and submits your F1 predictions to Superbru using real race data and an LLM via OpenRouter.

## How It Works

1. **Fetches F1 data** from free APIs (OpenF1 + Ergast):
   - Latest practice session lap times
   - Historical race & qualifying results at the circuit
   - Current driver standings
   - Last race results (recent form)

2. **AI Prediction** via OpenRouter LLM:
   - Sends all data to the model
   - Gets back: pole position, top 10, fastest lap

3. **Auto-submits to Superbru** via Playwright browser automation

---

## Setup

### 1. Install dependencies

```bash
npm install
npm run install-browser   # installs Chromium for Playwright
```

### 2. Configure credentials

```bash
cp .env.example .env
```

Edit `.env`:
```
SUPERBRU_EMAIL=your_email@example.com
SUPERBRU_PASSWORD=your_password
OPENROUTER_API_KEY=sk-or-xxxxxxxxxx
OPENROUTER_MODEL=google/gemini-flash-1.5
```

Get your OpenRouter key at: https://openrouter.ai

### 3. Run setup mode FIRST

This opens a real browser so you can see what Superbru looks like after login:

```bash
node index.js --setup
```

Screenshots will be saved to `/tmp/`. Based on what you see, you may need to update the CSS selectors in `src/superbru.js` to match Superbru's actual UI.

---

## Usage

### Dry run (predictions only, no submission)
```bash
node index.js --dry-run
```

### Full run (generate + submit to Superbru)
```bash
node index.js
```

### Verbose mode (see all API data + LLM prompt)
```bash
VERBOSE=true node index.js --dry-run
```

---

## Customizing the Browser Automation

Superbru may change their UI at any time. The selectors in `src/superbru.js` are best-guess patterns. After running `--setup`, you'll need to inspect the picks form and update these functions:

### Finding the right selectors

1. Run `node index.js --setup` to open the browser
2. Navigate to the F1 picks form manually
3. Right-click on a field → "Inspect" in browser DevTools
4. Copy the selector and update `src/superbru.js`

Key functions to update:
- `navigateToF1Predictor()` — URL path to reach F1 section
- `findUpcomingRacePicks()` — how to find the "Make picks" button
- The pole/top10/fastest lap selectors in `submitPredictions()`

### Superbru F1 Picks Form Structure

Superbru's F1 predictor typically uses one of these patterns:
- **Typeahead inputs**: Type a name, pick from autocomplete dropdown
- **Drag-and-drop**: Drag driver cards into order
- **Dropdown selects**: Standard `<select>` elements

---

## Scheduling (Auto-run before each race)

### Mac/Linux (cron)
Run every Saturday at 9am during F1 season:
```bash
crontab -e
# Add:
0 9 * * 6 cd /path/to/superbru-f1-agent && node index.js >> /tmp/f1agent.log 2>&1
```

### Windows (Task Scheduler)
Create a task that runs `node index.js` in the project directory on Saturdays.

---

## File Structure

```
superbru-f1-agent/
├── index.js              # Main runner
├── src/
│   ├── f1Data.js         # Fetches F1 data from OpenF1 + Ergast APIs
│   ├── predictor.js      # OpenRouter LLM prediction engine
│   └── superbru.js       # Playwright browser automation
├── .env                  # Your credentials (never commit this!)
├── .env.example          # Template
└── package.json
```

---

## Troubleshooting

**"Could not navigate to F1 predictor"**
→ Superbru's URL structure may have changed. Run `--setup` and find the F1 section manually, then update `navigateToF1Predictor()` in `src/superbru.js`.

**"Could not find driver in picker"**  
→ The driver name format may not match. Check the autocomplete suggestions and adjust name matching in `selectDriver()`.

**"OpenRouter API error"**
→ Check your API key and that you have credits. Visit https://openrouter.ai/account.

**Picks form not found**
→ You may need to join a Superbru F1 pool first. Do this manually once in the browser.

---

## OpenRouter Model Options

| Model | Speed | Cost | Quality |
|-------|-------|------|---------|
| `google/gemini-flash-1.5` | Fast | Very cheap | Great |
| `anthropic/claude-3-haiku` | Fast | Cheap | Excellent |
| `mistralai/mistral-small` | Fast | Cheap | Good |
| `anthropic/claude-3.5-sonnet` | Medium | Moderate | Best |

For F1 predictions, `gemini-flash-1.5` is the best value.
