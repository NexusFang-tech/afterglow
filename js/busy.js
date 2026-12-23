// How crowded a bar or restaurant is right now, 0 to 1. This is an estimate from
// the hour, the day and the weather. Google shows live busyness in Maps but
// doesn't offer it to developers, so a real feed can be plugged in as BUSY.
import { BUSY } from './config.js';
import { hash } from './kit.js';

const bump = (h, c, w) => { let d = Math.abs(h - c); d = Math.min(d, 24 - d); return Math.exp(-((d / w) ** 2)); };
//            Sun   Mon   Tue   Wed   Thu   Fri   Sat
const NIGHT = [0.42, 0.28, 0.36, 0.46, 0.68, 1.0, 1.0], TABLE = [0.7, 0.5, 0.56, 0.6, 0.75, 1.0, 1.0];
const SKY = { clear: 1, rain: 0.78, storm: 0.5, fog: 0.92, snow: 0.55 };
let feed = null;
export async function pollBusy(place) { feed = null; if (!BUSY) return; try { feed = await (await fetch(`${BUSY}?at=${place.lat.toFixed(3)},${place.lon.toFixed(3)}`)).json(); } catch { feed = null; } }
export function busy(v, hour, day, mood) {
  if (feed && feed[v.name] !== undefined) return feed[v.name];
  const night = hour < 5 ? (day + 6) % 7 : day, base = v.bar ? NIGHT[night] * (bump(hour, 23, 2.7) + 0.55 * bump(hour, 18.2, 1.7)) : TABLE[night] * (bump(hour, 19.2, 1.7) + 0.6 * bump(hour, 12.5, 1.2));
  const shut = v.bar ? hour > 2.1 && hour < 14 : hour > 22.6 || hour < 10.5; return shut ? 0 : Math.min(1, base * (SKY[mood] || 1) * (0.65 + hash(v.at[0] * 3 + v.at[1]) * 0.7));
}
export const words = b => b < 0.08 ? 'quiet' : b < 0.3 ? 'a few people out' : b < 0.6 ? 'steady' : b < 0.85 ? 'busy' : 'packed';
