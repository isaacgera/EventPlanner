// Venue location helpers: parse a pasted Google Maps link or "lat, lng",
// and build a Google Maps URL for an event. No network calls, no API key.

const NUM = "-?\\d{1,3}(?:\\.\\d+)?";
const COORDS = new RegExp(`^(${NUM})\\s*[,;\\s]\\s*(${NUM})$`);
const URL_PATTERNS = [
  /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
  /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  /[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)(-?\d+(?:\.\d+)?)/i,
];

const inRange = (lat, lng) => Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/**
 * @returns {{lat?:number,lng?:number,url?:string,error?:string}}
 * Empty object for empty input.
 */
export function parseLocation(input) {
  const s = String(input ?? "").trim();
  if (!s) return {};
  const m = s.match(COORDS);
  if (m) {
    const lat = Number(m[1]), lng = Number(m[2]);
    return inRange(lat, lng) ? { lat, lng } : { error: "Coordinates are out of range (latitude -90 to 90, longitude -180 to 180)." };
  }
  if (/^https?:\/\/\S+$/i.test(s) && s.length <= 500) {
    const out = { url: s };
    for (const p of URL_PATTERNS) {
      const mm = s.match(p);
      if (mm) {
        const lat = Number(mm[1]), lng = Number(mm[2]);
        if (inRange(lat, lng)) { out.lat = lat; out.lng = lng; break; }
      }
    }
    return out;
  }
  return { error: 'Paste a Google Maps link, or type "latitude, longitude".' };
}

export function hasCoords(ev) {
  return Number.isFinite(ev.venueLat) && Number.isFinite(ev.venueLng);
}

/** Best Google Maps URL for the event, or "" when there is nothing to point at. */
export function mapsUrl(ev) {
  if (hasCoords(ev)) return `https://www.google.com/maps/search/?api=1&query=${ev.venueLat},${ev.venueLng}`;
  if (ev.mapUrl) return ev.mapUrl;
  const q = ev.venueAddress || ev.venue;
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : "";
}

/** True when a URL points at Google Maps (google.* /maps, maps.google.*, maps.app.goo.gl, goo.gl/maps). */
export function isGoogleMapsUrl(url) {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    return h === "maps.app.goo.gl" || (h === "goo.gl" && u.pathname.startsWith("/maps"))
      || /^maps\.google\./.test(h) || (/(^|\.)google\.[a-z.]+$/.test(h) && u.pathname.startsWith("/maps"));
  } catch (e) { return false; }
}

/** Link label: Google links (and links we build from coordinates or the address) say Google Maps. */
export function mapLinkLabel(ev) {
  if (hasCoords(ev) || !ev.mapUrl) return "Open in Google Maps";
  return isGoogleMapsUrl(ev.mapUrl) ? "Open in Google Maps" : "Open map";
}

/** Value to show back in the form's single map field. */
export function mapFieldValue(ev) {
  if (ev.mapUrl) return ev.mapUrl;
  if (hasCoords(ev)) return mapsUrl(ev); // show a link, not raw coordinates
  return "";
}
