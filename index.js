// index.js - Main entry point for Superbru F1 Agent
import 'dotenv/config';
import { collectRaceWeekendData } from './src/f1Data.js';
import { generatePredictions, displayPredictions } from './src/predictor.js';

async function main() {
  console.log('🏎️  ===== SUPERBRU F1 AGENT =====\n');

  try {
    // Step 1: Collect F1 data from OpenF1 + Ergast APIs
    const raceData = await collectRaceWeekendData();

    // Step 2: Generate AI predictions via OpenRouter
    const predictions = await generatePredictions(raceData);

    // Step 3: Display picks for your review
    displayPredictions(predictions, raceData.weekend);

  } catch (err) {
    console.error('\n❌ Error:', err.message);
    if (process.env.VERBOSE === 'true') console.error(err.stack);
    process.exit(1);
  }
}

main();
