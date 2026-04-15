/**
 * alert-push.js
 * POSTs alerts to the MyHome API endpoint.
 * Currently logs only (Alex wires the real endpoint).
 *
 * Target: POST http://localhost:3000/api/radar/alert
 *   (or ALERT_ENDPOINT env var)
 */

const axios = require('axios');

const ALERT_ENDPOINT = process.env.ALERT_ENDPOINT || 'http://localhost:3000/api/radar/alert';

async function pushAlert(alert) {
  // Always log — useful in Railway logs even before MyHome wires the endpoint
  console.log('[alert-push] Pushing alert:', JSON.stringify(alert));

  try {
    const res = await axios.post(ALERT_ENDPOINT, alert, {
      timeout: 8000,
      headers: { 'Content-Type': 'application/json' },
    });
    console.log(`[alert-push] Delivered to ${ALERT_ENDPOINT} — status ${res.status}`);
  } catch (err) {
    // Non-fatal: log and continue. MyHome endpoint may not be live yet.
    console.warn(`[alert-push] Could not reach ${ALERT_ENDPOINT}: ${err.message} (will retry next poll)`);
  }
}

module.exports = { pushAlert };
