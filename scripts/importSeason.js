// scripts/importSeason.js
// Once-off / backfill importer: pulls every Practice/Qualifying/Race session for a
// given year (plus driver lists, classification results, and post-race standings
// snapshots) from OpenF1 and saves them into MySQL.
//
// Usage:
//   node scripts/importSeason.js [year]      (defaults to the current year)
//
// Run it once for the current year to seed this season. You can also run it for
// previous years (e.g. `node scripts/importSeason.js 2025`) so getHistoricalRaces()
// has circuit-history data to compare against.

import 'dotenv/config';
import { fetchSessions } from '../src/openf1Client.js';
import { upsertSession, saveSessionResults, saveStandings } from '../src/importHelpers.js';
import { closePool } from '../src/db.js';

const SESSION_TYPES = ['Practice', 'Qualifying', 'Race'];

async function importSeason(year) {
  console.log(`🏎️  Importing ${year} season from OpenF1...`);
  const now = new Date();

  let sessions = [];
  for (const sessionType of SESSION_TYPES) {
    const batch = await fetchSessions({ year, sessionType });
    sessions.push(...batch);
  }
  sessions.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));
  console.log(`   Found ${sessions.length} sessions (${SESSION_TYPES.join(', ')})`);

  let resultsSaved = 0;
  let standingsSaved = 0;

  for (const session of sessions) {
    const year = await upsertSession(session);
    const completed = new Date(session.date_end) < now;
    if (!completed) continue;

    try {
      const saved = await saveSessionResults(session, year);
      if (saved > 0) {
        resultsSaved++;
        console.log(`   ✅ ${session.session_name} (${session.session_key}) — ${saved} results saved`);
      }
    } catch (e) {
      console.warn(`   ⚠️  Could not save results for ${session.session_name} (${session.session_key}):`, e.message);
    }

    if (session.session_type === 'Race') {
      try {
        const saved = await saveStandings(session, year);
        if (saved > 0) {
          standingsSaved++;
          console.log(`   ✅ Standings snapshot as of ${session.session_name} (${session.session_key}) — ${saved} drivers`);
        }
      } catch (e) {
        console.warn(`   ⚠️  Could not save standings for ${session.session_name} (${session.session_key}):`, e.message);
      }
    }
  }

  console.log(`\n✅ Done — saved results for ${resultsSaved} session(s) and ${standingsSaved} standings snapshot(s).`);
}

const year = Number(process.argv[2]) || new Date().getFullYear();

try {
  await importSeason(year);
} catch (err) {
  console.error('\n❌ Import failed:', err.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
