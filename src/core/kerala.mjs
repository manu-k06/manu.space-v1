import { ease, progress } from './math.mjs';

// Integrate a smooth velocity ramp at either end of the logarithmic zoom.
// The cruise spans the cloud pass so two accelerations don't stack there.
function descentZoom(travel) {
  const t = progress(travel, 1.24, 1.68);
  const ramp = .25;
  const cruiseSpeed = 1 / (1 - ramp);
  const edge = Math.min(t, 1 - t);
  const u = edge / ramp;
  const distance = cruiseSpeed * (edge < ramp
    ? ramp * u ** 3 * (1 - .5 * u)
    : edge - ramp / 2);
  return t < .5 ? distance : 1 - distance;
}

// Zoom from ~410 km to ~33 km vertically. Preserve the original framing without the tile.
export function keralaZoom(travel, readyAt, now) {
  if (travel <= 1.24 || travel >= 2.46 || now <= readyAt) return 0;
  const loaded = ease(now - readyAt, 0, 1400);
  const descent = descentZoom(travel);
  const departure = ease(travel, 2.08, 2.46);
  return 3.65 * loaded * descent * (1 - departure);
}
