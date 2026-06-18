// scripts/syncResults.js
// Incremental "save what just finished" sync. Run this after a practice session,
// qualifying, or the race itself wraps up — it finds the current race weekend,
// makes sure it (and its sessions/drivers) are in the DB, then saves results for
// any session that has ended but isn't saved yet. If a Race session was just
// saved, it also captures a championship-standings snapshot.
//
// Usage:
//   node scripts/syncResults.js
//
// Idempotent — safe to run repeatedly; sessions that are already saved are skipped.

import 'dotenv/config';
import { fetchSessions } from '../src/openf1Client.js';
import { upsertSession, saveSessionResults, saveStandings, hasSessionResults } from '../src/importHelpers.js';
import { closePool } from '../src/db.js';

async function findCurrentMeeting(year, now) {
  const raceSessions = await fetchSessions({ year, sessionType: 'Race' });
  if (!raceSessions || raceSessions.length === 0) {
    throw new Error(`No race sessions found for ${year} via OpenF1`);
  }

  raceSessions.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));
  const upcoming = raceSessions.filter(s => new Date(s.date_start) > now);
  return upcoming.length > 0 ? upcoming[0] : raceSessions[raceSessions.length - 1];
}

async function syncResults() {
  const now = new Date();
  const year = now.getFullYear();

  console.log('🏎️  Syncing latest session results from OpenF1...');

  const raceSession = await findCurrentMeeting(year, now);
  console.log(`   📍 Current race weekend: ${raceSession.circuit_short_name || raceSession.location} (meeting ${raceSession.meeting_key})`);

  const weekendSessions = await fetchSessions({ meetingKey: raceSession.meeting_key });
  weekendSessions.sort((a, b) => new Date(a.date_start) - new Date(b.date_start));

  let saved = 0;
  for (const session of weekendSessions) {
    const sessionYear = await upsertSession(session);

    const completed = new Date(session.date_end) < now;
    if (!completed) continue;

    if (await hasSessionResults(session.session_key)) {
      console.log(`   ⏭️  ${session.session_name} already saved — skipping`);
      continue;
    }

    try {
      const count = await saveSessionResults(session, sessionYear);
      if (count > 0) {
        saved++;
        console.log(`   ✅ ${session.session_name} (${session.session_key}) — ${count} results saved`);

        if (session.session_type === 'Race') {
          const standingsCount = await saveStandings(session, sessionYear);
          console.log(`   ✅ Standings snapshot as of ${session.session_name} — ${standingsCount} drivers`);
        }
      } else {
        console.log(`   ⚠️  ${session.session_name} has ended but no results are published yet`);
      }
    } catch (e) {
      console.warn(`   ⚠️  Could not save results for ${session.session_name} (${session.session_key}):`, e.message);
    }
  }

  if (saved === 0) {
    console.log('\n✅ Nothing new to sync — everything completed so far is already saved.');
  } else {
    console.log(`\n✅ Done — saved ${saved} new session(s).`);
  }
}

try {
  await syncResults();
} catch (err) {
  console.error('\n❌ Sync failed:', err.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
