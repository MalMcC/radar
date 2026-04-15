/**
 * poller-planning.js
 * Polls planning.data.gov.uk for planning applications near each user.
 *
 * API: https://www.planning.data.gov.uk/api/v1/entity.json
 *      ?dataset=planning-application
 *      &entries=active
 *      &geometry_relation=intersects
 *      &entries_date_after={YYYY-MM-DD}
 *      &bbox={minLon},{minLat},{maxLon},{maxLat}
 */

const axios = require('axios');
const { getAllActiveUsers, hasSeen, markSeen, createAlert, updateUserLatLon } = require('./db');
const { postcodeToLatLon, boundingBox } = require('./geo');
const { pushAlert } = require('./alert-push');

const PLANNING_BASE = 'https://www.planning.data.gov.uk/api/v1/entity.json';

const LOOKBACK_DAYS = process.env.LOOKBACK_DAYS ? parseInt(process.env.LOOKBACK_DAYS) : 30;

function minDate() {
  const d = new Date();
  d.setDate(d.getDate() - LOOKBACK_DAYS);
  return d.toISOString().split('T')[0];
}

async function pollPlanning() {
  console.log('[planning] Starting poll…');
  const users = getAllActiveUsers();
  if (!users.length) {
    console.log('[planning] No active users, skipping.');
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

      const bbox = boundingBox(lat, lon, user.radius_km);
      // bbox param: minLon,minLat,maxLon,maxLat (GeoJSON order)
      const bboxParam = `${bbox.minLon},${bbox.minLat},${bbox.maxLon},${bbox.maxLat}`;

      const url = `${PLANNING_BASE}?dataset=planning-application&entries=active&geometry_relation=intersects&entries_date_after=${since}&bbox=${bboxParam}&limit=50`;
      console.log(`[planning] Fetching for user ${user.id} (${user.postcode}): ${url}`);

      const res = await axios.get(url, { timeout: 15000 });
      const entities = res.data?.entities || res.data?.results || [];
      console.log(`[planning] Got ${entities.length} planning applications near ${user.postcode}`);

      for (const entity of entities) {
        const externalId = String(entity.entity || entity.reference || entity.id || JSON.stringify(entity).slice(0, 64));

        if (hasSeen('planning', externalId, user.id)) continue;
        markSeen('planning', externalId, user.id);

        const appRef = entity.reference || entity['planning-application'] || externalId;
        const description = entity.name || entity.description || entity['description'] || 'Planning application';
        const address = entity.point_geom?.coordinates
          ? `Lat ${entity.point_geom.coordinates[1].toFixed(4)}, Lon ${entity.point_geom.coordinates[0].toFixed(4)}`
          : (entity.address || entity.site_address || null);

        const startDate = entity['start-date'] || entity.startDate || entity.entry_date || null;
        const appType = entity['application-type'] || entity.applicationType || 'Planning application';
        const statusLabel = entity['development-description'] || entity.status || '';

        const title = `Nearby planning: ${appType}`;
        const detail = `Reference ${appRef}: ${description}${statusLabel ? ' — ' + statusLabel : ''}${address ? ' at ' + address : ''}.`;
        const sourceUrl = entity['planning-application-url']
          || `https://www.planning.data.gov.uk/entity/${externalId}`;

        const alertId = createAlert({
          userId: user.id,
          type: 'planning',
          title,
          address,
          detail,
          sourceUrl,
          occurredAt: startDate,
        });

        console.log(`[planning] Alert created #${alertId}: ${title}`);

        await pushAlert({
          alertId,
          userId: user.id,
          type: 'planning',
          title,
          address,
          detail,
          sourceUrl,
          occurredAt: startDate,
        });
      }
    } catch (err) {
      console.error(`[planning] Error for user ${user.id}:`, err.message);
    }
  }

  console.log('[planning] Poll complete.');
}

module.exports = { pollPlanning };
