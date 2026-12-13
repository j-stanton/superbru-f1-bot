// scripts/syncResults.js
// Run after sessions finish: saves whatever is missing from the last 14 days,
// and re-checks results that penalties can still change. Safe to run repeatedly.
//
// Usage:
//   node scripts/syncResults.js

import 'dotenv/config';
import { runImport } from '../src/importHelpers.js';
import { closePool } from '../src/db.js';

try {
  console.log('🏎️  Syncing latest session results from OpenF1...');
  const saved = await runImport({ mode: 'sync' }, ({ session, detail }) => console.log(`   ${session}: ${detail}`));
  console.log(saved ? `\n✅ Done — new data for ${saved} session(s).` : '\n✅ Nothing new to sync.');
} catch (err) {
  console.error('\n❌ Sync failed:', err.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
