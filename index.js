// index.js - Main entry point for Superbru F1 Agent
import 'dotenv/config';
import { collectRaceWeekendData } from './src/f1Data.js';
import { generatePredictions, displayPredictions, modelName } from './src/predictor.js';
import { savePrediction } from './src/picks.js';
import { closePool } from './src/db.js';

async function main() {
  console.log('🏎️  ===== SUPERBRU F1 AGENT =====\n');

  try {
    // Step 1: Collect F1 data from the local database
    const raceData = await collectRaceWeekendData();

    // Step 2: Generate AI predictions via OpenRouter
    const predictions = await generatePredictions(raceData);

    // Step 3: Display picks for your review
    displayPredictions(predictions, raceData.weekend);

    // Step 4: Keep it, so it can be locked in as picks from the dashboard
    const id = await savePrediction(raceData.weekend.meetingKey, predictions, modelName());
    console.log(`\n💾  Saved as prediction #${id} — lock it in from the dashboard's Predict tab.`);
    await closePool();

  } catch (err) {
    console.error('\n❌ Error:', err.message);
    if (process.env.VERBOSE === 'true') console.error(err.stack);
    process.exit(1);
  }
}

main();
