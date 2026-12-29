import { ease } from './math.mjs';

// Zoom from ~410 km to ~33 km vertically. Preserve the original framing without the tile.
export function keralaZoom(travel, readyAt, now) {
  if (travel <= 1.24 || travel >= 2.46 || now <= readyAt) return 0;
  const loaded = ease(now - readyAt, 0, 1400);
  const descent = ease(travel, 1.24, 1.68);
  const departure = ease(travel, 2.08, 2.46);
  return 3.65 * loaded * descent * (1 - departure);
}
