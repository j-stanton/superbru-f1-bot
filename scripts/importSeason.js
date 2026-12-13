// scripts/importSeason.js
// Backfills a season from OpenF1: whatever finished sessions are still missing
// results, standings, starting grids, fastest laps or sprint team points.
//
// Usage:
//   node scripts/importSeason.js [year]      (defaults to the current year)
//
// Run it for previous years too (e.g. `node scripts/importSeason.js 2025`) so
// predictions have circuit history to compare against.

import 'dotenv/config';
import { runImport } from '../src/importHelpers.js';
import { closePool } from '../src/db.js';

const year = Number(process.argv[2]) || new Date().getUTCFullYear();

try {
  console.log(`🏎️  Importing ${year} season from OpenF1...`);
  const saved = await runImport({ mode: 'season', year }, ({ session, detail }) => console.log(`   ${session}: ${detail}`));
  console.log(`\n✅ Done — new data for ${saved} session(s).`);
} catch (err) {
  console.error('\n❌ Import failed:', err.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
