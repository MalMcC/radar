/**
 * geo.js — Postcode → lat/lon lookup and Haversine distance
 */

const axios = require('axios');

const POSTCODES_IO = 'https://api.postcodes.io/postcodes';

/**
 * Fetch lat/lon for a UK postcode.
 * @param {string} postcode
 * @returns {{ lat: number, lon: number }}
 */
async function postcodeToLatLon(postcode) {
  const clean = postcode.replace(/\s+/g, '').toUpperCase();
  const url = `${POSTCODES_IO}/${encodeURIComponent(clean)}`;
  const res = await axios.get(url, { timeout: 10000 });
  if (res.data.status !== 200 || !res.data.result) {
    throw new Error(`postcodes.io: no result for ${postcode}`);
  }
  const { latitude, longitude } = res.data.result;
  return { lat: latitude, lon: longitude };
}

/**
 * Haversine distance between two lat/lon points.
 * @returns {number} distance in km
 */
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Build a lat/lon bounding box for a radius (km).
 * Returns { minLat, maxLat, minLon, maxLon }
 */
function boundingBox(lat, lon, radiusKm) {
  const latDelta = radiusKm / 111.0;
  const lonDelta = radiusKm / (111.0 * Math.cos(toRad(lat)));
  return {
    minLat: lat - latDelta,
    maxLat: lat + latDelta,
    minLon: lon - lonDelta,
    maxLon: lon + lonDelta,
  };
}

module.exports = { postcodeToLatLon, haversineKm, boundingBox };
