/**
 * Reads "12.97, 77.59" or a full Google Maps link (…/@12.97,77.59,15z, ?q=12.97,77.59, or a place's !3d…!4d… pin).
 * Null when nothing on the globe is found.
 * ponytail: short maps.app.goo.gl links hide the coordinates behind a redirect the browser cannot follow; open them and paste the long one.
 */
export function parseLocation(text: string): { lat: number; lng: number } | null {
  let s = text.trim();
  try { s = decodeURIComponent(s); } catch { /* keep as typed */ }
  const num = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
  const m = s.match(new RegExp(`!3d${num}!4d${num}`)) ?? s.match(new RegExp(`${num}\\s*,\\s*${num}`));
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
