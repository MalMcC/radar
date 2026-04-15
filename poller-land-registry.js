/**
 * poller-land-registry.js
 * Polls HM Land Registry Price Paid Data (PPD) for recent transactions
 * near each active user's postcode.
 *
 * API: https://landregistry.data.gov.uk/data/ppi/transaction-record.json
 *      ?postcode={postcode}&min-date={YYYY-MM-DD}
 */

const axios = require('axios');
const { getAllActiveUsers, hasSeen, markSeen, createAlert, updateUserLatLon } = require('./db');
const { postcodeToLatLon, haversineKm } = require('./geo');
const { pushAlert } = require('./alert-push');

const PPD_BASE = 'https://landregistry.data.gov.uk/data/ppi/transaction-record.json';

// Look back this many days on each poll
const LOOKBACK_DAYS = process.env.LOOKBACK_DAYS ? parseInt(process.env.LOOKBACK_DAYS) : 30;

function minDate() {
  const d = new Date();
  d.setDate(d.getDate() - LOOKBACK_DAYS);
  return d.toISOString().split('T')[0];
}

function formatPrice(price) {
  if (!price) return 'Unknown';
  return '£' + Number(price).toLocaleString('en-GB');
}

function extractAddress(item) {
  const addr = item.propertyAddress || {};
  const parts = [
    addr.paon,
    addr.saon,
    addr.street,
    addr.town,
    addr.postcode,
  ].filter(Boolean);
  return parts.join(', ');
}

async function pollLandRegistry() {
  console.log('[land-registry] Starting poll…');
  const users = getAllActiveUsers();
  if (!users.length) {
    console.log('[land-registry] No active users, skipping.');
    return;
  }

  const since = minDate();

  for (const user of users) {
    try {
      // Ensure we have lat/lon
      let { lat, lon } = user;
      if (!lat || !lon) {
        const coords = await postcodeToLatLon(user.postcode);
        lat = coords.lat;
        lon = coords.lon;
        updateUserLatLon(user.id, lat, lon);
      }

      const url = `${PPD_BASE}?postcode=${encodeURIComponent(user.postcode)}&min-date=${since}&_limit=50`;
      console.log(`[land-registry] Fetching for user ${user.id} (${user.postcode}): ${url}`);

      const res = await axios.get(url, { timeout: 15000 });
      const items = res.data?.result?.items || [];
      console.log(`[land-registry] Got ${items.length} records for ${user.postcode}`);

      for (const item of items) {
        // Unique ID: transaction GUID or composed key
        const externalId = item.transactionId || item['@id'] || JSON.stringify(item).slice(0, 64);

        if (hasSeen('land-registry', externalId, user.id)) continue;
        markSeen('land-registry', externalId, user.id);

        // Distance filter
        const itemLat = item.propertyAddress?.lat;
        const itemLon = item.propertyAddress?.lon;
        if (itemLat && itemLon) {
          const dist = haversineKm(lat, lon, itemLat, itemLon);
          if (dist > user.radius_km) continue;
        }

        const address = extractAddress(item);
        const price = formatPrice(item.pricePaid);
        const propType = item.propertyType?.prefLabel || item.propertyType || 'Property';
        const transDate = item.transactionDate || item.transferDate || null;

        const title = `Nearby sale: ${propType} sold for ${price}`;
        const detail = `A ${propType.toLowerCase()} at ${address} sold for ${price}${transDate ? ' on ' + transDate : ''}.`;
        const sourceUrl = item['@id'] || `${PPD_BASE}?postcode=${encodeURIComponent(user.postcode)}`;

        const alertId = createAlert({
          userId: user.id,
          type: 'sale',
          title,
          address,
          detail,
          sourceUrl,
          occurredAt: transDate,
        });

        console.log(`[land-registry] Alert created #${alertId}: ${title}`);

        await pushAlert({
          alertId,
          userId: user.id,
          type: 'sale',
          title,
          address,
          detail,
          sourceUrl,
          occurredAt: transDate,
        });
      }
    } catch (err) {
      console.error(`[land-registry] Error for user ${user.id}:`, err.message);
    }
  }

  console.log('[land-registry] Poll complete.');
}

module.exports = { pollLandRegistry };
