import { firstLight, flightEnd } from './descent.mjs';
import { ease, mix } from './math.mjs';

// The horizon has already closed at blackout. Leave the intervening frames
// truly black, then open the projector along the same horizontal axis.
// Travel begins at the Work anchor. Neither coordinate depends on wall time.
export function cinemaShot(flight, travel) {
  const beam = ease(flight, firstLight, .976);
  const spread = ease(flight, firstLight, 1.015);
  const push = ease(flight, .959, flightEnd);
  const preview = ease(travel, .13, .49);
  const dissolve = ease(travel, .14, .39);
  return {
    light: beam * (1 - ease(flight, .977, 1.025)),
    width: mix(.025, 1.15, spread),
    height: mix(.12, 1.6, spread),
    dust: ease(flight, .962, .996) * (1 - dissolve),
    posters: ease(flight, .968, 1.018) * (1 - dissolve),
    depth: mix(-1720, 0, push) + 1270 * Math.min(travel, .39),
    title: ease(flight, 1.002, 1.045) * (1 - ease(travel, .035, .26)),
    scale: mix(.56, 1, push) + .15 * ease(travel, 0, .26),
    caption: ease(flight, 1.016, 1.05),
    details: ease(flight, 1.03, 1.055),
    preview
  };
}
