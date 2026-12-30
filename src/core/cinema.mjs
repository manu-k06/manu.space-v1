import { firstLight, flightEnd } from './descent.mjs';
import { ease, mix } from './math.mjs';

// Flight controls the passage through the posters. Travel starts at Work.
// Derive both from scroll position so a reverse pass retraces the same shot.
export function cinemaShot(flight, travel) {
  const projection = ease(flight, firstLight, .951);
  const pass = ease(flight, .938, 1.012);
  const push = ease(flight, .951, flightEnd);
  const dissolve = ease(travel, .14, .39);
  const preview = ease(travel, .13, .49);
  return {
    light: projection * (1 - ease(flight, .958, 1.006)),
    spread: mix(.15, 1.45, pass),
    lead: ease(flight, .943, .962) * (1 - ease(flight, .994, 1.01)),
    // Ease the camera sideways late enough to read the artwork first.
    leadX: -55 * pass ** 3,
    leadY: 6 * pass,
    leadZ: mix(-1600, 600, pass),
    leadAngle: mix(-6, 36, pass),
    leadScale: mix(.32, 1, pass),
    dustScale: mix(.72, 1.4, push),
    dust: ease(flight, .941, .967) * (1 - dissolve),
    posters: ease(flight, .956, .995) * (1 - dissolve),
    depth: mix(-2160, 0, push) + 1270 * Math.min(travel, .39),
    drift: 6 * (1 - push),
    title: ease(flight, 1.002, 1.045) * (1 - ease(travel, .035, .26)),
    scale: mix(.67, 1, ease(flight, 1.002, flightEnd)) + .15 * ease(travel, 0, .26),
    caption: ease(flight, 1.016, 1.05),
    details: ease(flight, 1.03, 1.055),
    preview
  };
}
