/**
 * scheduler.js — Radar main entry point
 *
 * Cron schedule (UTC): 06:00, 10:00, 14:00, 18:00
 * On each tick: runs Land Registry + Planning pollers in parallel.
 */

const cron = require('node-cron');
const { init: initDb } = require('./db');
const { pollLandRegistry } = require('./poller-land-registry');
const { pollPlanning } = require('./poller-planning');

async function runPollers() {
  console.log(`\n[radar] ===== Poll cycle starting at ${new Date().toISOString()} =====`);
  try {
    await Promise.allSettled([
      pollLandRegistry(),
      pollPlanning(),
    ]);
  } catch (err) {
    console.error('[radar] Unexpected error in poll cycle:', err);
  }
  console.log(`[radar] ===== Poll cycle complete =====\n`);
}

async function main() {
  console.log('[radar] 🏠 Radar starting up…');

  // Initialise DB (creates tables + seeds test user)
  await initDb();

  // Schedule: 4× daily at 06:00, 10:00, 14:00, 18:00 UTC
  const schedule = '0 6,10,14,18 * * *';
  cron.schedule(schedule, runPollers, { timezone: 'UTC' });
  console.log(`[radar] Cron scheduled: ${schedule} UTC`);

  // Run immediately on startup so we can verify everything works
  if (process.env.RUN_ON_START !== 'false') {
    console.log('[radar] Running initial poll on startup…');
    await runPollers();
  }

  console.log('[radar] ✅ Radar is running. Waiting for next scheduled poll…');
}

main().catch(err => {
  console.error('[radar] Fatal error:', err);
  process.exit(1);
});
