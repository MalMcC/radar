# 🏠 Radar — ModelProp Home Intelligence Service

Radar polls free UK property data sources 4× daily and pushes alerts to the MyHome API when relevant events occur near a homeowner's address.

## Features

- **Land Registry Price Paid** — nearby sales
- **Planning Applications** — nearby planning activity
- **Deduplication** — each event is only alerted once per user
- **SQLite** — zero-dependency local persistence
- **Railway-ready** — deploy with `railway.toml`

## Data Sources

| Source | API | Notes |
|---|---|---|
| HM Land Registry PPD | `landregistry.data.gov.uk` | Free, no key needed |
| Planning Applications | `planning.data.gov.uk` | Free, no key needed |
| Postcode → Lat/Lon | `api.postcodes.io` | Free, no key needed |

## Quick Start

```bash
npm install
node scheduler.js
```

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DB_PATH` | `./radar.db` | Path to SQLite database file |
| `LOOKBACK_DAYS` | `30` | How far back to search for events |
| `ALERT_ENDPOINT` | `http://localhost:3000/api/radar/alert` | MyHome API endpoint for alert delivery |
| `RUN_ON_START` | `true` | Set to `false` to skip initial poll on startup |

## Cron Schedule

Runs 4× daily at **06:00, 10:00, 14:00, 18:00 UTC** using `node-cron`.

## Database Schema

```sql
agents(id, slug, name, logo_url, active)
users(id, postcode, lat, lon, radius_km, notifications_enabled, referring_agent_id)
seen_events(source, external_id, user_id, seen_at)
alerts(id, user_id, type, title, address, detail, source_url, occurred_at, created_at)
```

## Test User (auto-seeded)

```json
{ "postcode": "BS1 4JT", "radius_km": 1, "notifications_enabled": true }
```

## Alert Push

Alerts are POSTed to `ALERT_ENDPOINT` as JSON:

```json
{
  "alertId": 1,
  "userId": 1,
  "type": "sale",
  "title": "Nearby sale: Flat sold for £320,000",
  "address": "12 Broad Quay, Bristol, BS1 4JT",
  "detail": "A flat at 12 Broad Quay, Bristol sold for £320,000 on 2026-03-15.",
  "sourceUrl": "https://landregistry.data.gov.uk/...",
  "occurredAt": "2026-03-15"
}
```

If the endpoint is unreachable, the alert is still saved locally and the error is logged (non-fatal). It will not retry — the next poll cycle is the retry.

## Railway Deployment

1. Push to GitHub
2. Connect repo in Railway
3. Railway auto-detects `railway.toml` and runs `node scheduler.js`
4. Set `ALERT_ENDPOINT` env var to the deployed MyHome API URL

## Files

| File | Purpose |
|---|---|
| `scheduler.js` | Entry point, wires cron + pollers |
| `db.js` | SQLite setup, schema, helpers |
| `geo.js` | Postcode → lat/lon, Haversine, bounding box |
| `poller-land-registry.js` | Land Registry PPD poller |
| `poller-planning.js` | Planning applications poller |
| `alert-push.js` | POSTs alerts to MyHome API |
| `railway.toml` | Railway deployment config |
