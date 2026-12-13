// src/predictor.js
// Uses OpenRouter LLM to generate F1 predictions based on OpenF1 data

import { matchTeam } from './scoring.js';

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

function formatTime(seconds) {
  if (!seconds) return 'N/A';
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toFixed(3).padStart(6, '0');
  return `${m}:${s}`;
}

function buildPrompt(data) {
  const { weekend, allPracticeSessions, qualifyingResult, historicalRaces, recentRaces, standings, sprintTeams } = data;

  let prompt = `You are an expert F1 analyst making predictions for a fantasy predictor game (Superbru).

## Upcoming Race
- Circuit: ${weekend.circuitName}
- Country: ${weekend.country}
- Date: ${weekend.dateStart.slice(0, 10)}

## Your Task
Predict:
1. **Pole Position** — who starts the Grand Prix at the front of the grid (allow for grid penalties)
2. **Top 10 Race Finishers** — positions 1–10 in order
3. **Fastest Lap** — who sets the fastest lap during the race
${sprintTeams ? `4. **Sprint Team** — the team whose two drivers score the most points combined in the sprint race
   Teams: ${sprintTeams.join(', ')}
` : ''}
## Scoring
Each picked driver who finishes in the top 10 scores, with extra for the exact position
(more on the podium) and a bonus for naming all three podium finishers.

`;

  // Qualifying (most predictive for pole)
  if (qualifyingResult) {
    prompt += `## Qualifying Results (${qualifyingResult.sessionName})\n`;
    qualifyingResult.drivers.slice(0, 10).forEach(d => {
      prompt += `  P${d.position}. ${d.driverName} (${d.teamName}) — ${d.lapTime}\n`;
    });
    prompt += '\n';
  } else {
    prompt += `## Qualifying Results\nNot yet available — use practice pace as proxy.\n\n`;
  }

  // Practice sessions (most recent first, top 10 each)
  if (allPracticeSessions.length > 0) {
    allPracticeSessions.forEach(session => {
      prompt += `## ${session.sessionName} Results\n`;
      session.drivers.slice(0, 10).forEach(d => {
        prompt += `  P${d.position}. ${d.driverName} (${d.teamName}) — ${d.lapTime}\n`;
      });
      prompt += '\n';
    });
  } else {
    prompt += `## Practice Results\nNo practice data available yet.\n\n`;
  }

  // Historical races at this circuit
  if (historicalRaces.length > 0) {
    prompt += `## Historical Race Results at ${weekend.circuitName}\n`;
    historicalRaces.forEach(({ year, top10, fastestLap }) => {
      prompt += `### ${year}\n`;
      top10.slice(0, 5).forEach(r => {
        prompt += `  P${r.position}. ${r.driverName} (${r.teamName})\n`;
      });
      if (fastestLap) prompt += `  ⚡ Fastest Lap: ${fastestLap}\n`;
    });
    prompt += '\n';
  }

  // Recent races (form guide)
  if (recentRaces && recentRaces.length > 0) {
    prompt += `## Recent Race Results (Form Guide)\n`;
    recentRaces.forEach(race => {
      prompt += `### ${race.raceName} (${race.date})\n`;
      race.top10.slice(0, 5).forEach(r => {
        prompt += `  P${r.position}. ${r.driverName} (${r.teamName})\n`;
      });
    });
    prompt += '\n';
  }

  // Season standings
  if (standings.length > 0) {
    prompt += `## ${weekend.year} Driver Standings (Top 10)\n`;
    standings.slice(0, 10).forEach(s => {
      prompt += `  P${s.position}. ${s.driverName} (${s.teamName}) — ${s.points} pts, ${s.wins} wins\n`;
    });
    prompt += '\n';
  }

  prompt += `## Analysis Guidelines
- If qualifying data is available, it is the strongest indicator for pole and front rows.
- Practice pace is the next best signal.
- Circuit characteristics matter: street circuits vs high-speed vs technical.
- Recent form (last race) shows team momentum.
- Historical results at this exact circuit reveal circuit-specific strengths.
- Fastest lap is often set by a top-5 finisher on fresh tyres late in the race.

Respond ONLY with a JSON object — no markdown fences, no preamble:
{
  "reasoning": "2-3 sentence summary of key factors driving your predictions",
  "polePosition": "Full Driver Name",
  "top10": [
    "1st Place Driver Name",
    "2nd Place Driver Name",
    "3rd Place Driver Name",
    "4th Place Driver Name",
    "5th Place Driver Name",
    "6th Place Driver Name",
    "7th Place Driver Name",
    "8th Place Driver Name",
    "9th Place Driver Name",
    "10th Place Driver Name"
  ],
  "fastestLap": "Full Driver Name",${sprintTeams ? '\n  "sprintTeam": "Team Name",' : ''}
  "confidence": "low|medium|high"
}`;

  return prompt;
}

export const modelName = () => process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash';

export async function generatePredictions(data) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model  = modelName();

  if (!apiKey || apiKey.startsWith('sk-or-xxx')) {
    throw new Error('OPENROUTER_API_KEY not set in .env file');
  }

  console.log(`\n🤖 Generating predictions with ${model}...`);

  const prompt = buildPrompt(data);

  if (process.env.VERBOSE === 'true') {
    console.log('\n--- PROMPT ---\n' + prompt + '\n--- END ---\n');
  }

  const response = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    method : 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type' : 'application/json',
      'HTTP-Referer' : 'https://github.com/j-stanton/superbru-f1-bot',
      'X-Title'      : 'Superbru F1 Agent',
    },
    body: JSON.stringify({
      model,
      messages   : [{ role: 'user', content: prompt }],
      temperature: 0.3,
      max_tokens : 4000, // reasoning models spend tokens before answering
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`OpenRouter API error ${response.status}: ${err}`);
  }

  const result  = await response.json();
  const content = result.choices?.[0]?.message?.content;
  if (!content) throw new Error('Empty response from LLM');

  if (process.env.VERBOSE === 'true') {
    console.log('\n--- LLM RESPONSE ---\n' + content + '\n--- END ---\n');
  }

  try {
    const cleaned     = content.replace(/```json\n?|\n?```/g, '').trim();
    const predictions = JSON.parse(cleaned);

    if (!predictions.polePosition || !Array.isArray(predictions.top10) || !predictions.fastestLap) {
      throw new Error('Missing required fields in LLM response');
    }
    if (predictions.top10.length !== 10) {
      throw new Error(`Expected 10 top finishers, got ${predictions.top10.length}`);
    }
    // an unrecognised team is dropped: the sprint pick can still be chosen by hand
    predictions.sprintTeam = data.sprintTeams ? matchTeam(predictions.sprintTeam, data.sprintTeams) : null;

    return predictions;
  } catch (e) {
    throw new Error(`Failed to parse LLM predictions: ${e.message}\nRaw: ${content}`);
  }
}

export function displayPredictions(predictions, weekendInfo) {
  console.log('\n' + '='.repeat(52));
  console.log(`🏆  F1 PREDICTIONS — ${weekendInfo.circuitName}, ${weekendInfo.country}`);
  console.log('='.repeat(52));
  console.log(`\n🎯  POLE POSITION : ${predictions.polePosition}`);
  console.log(`⚡  FASTEST LAP   : ${predictions.fastestLap}`);
  if (predictions.sprintTeam) console.log(`🏁  SPRINT TEAM   : ${predictions.sprintTeam}`);
  console.log(`\n📊  TOP 10 FINISH :`);
  predictions.top10.forEach((driver, idx) => {
    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `P${idx + 1}`;
    console.log(`     ${medal}  ${driver}`);
  });
  console.log(`\n💭  ${predictions.reasoning}`);
  console.log(`📈  Confidence: ${predictions.confidence.toUpperCase()}`);
  console.log('='.repeat(52));
}
