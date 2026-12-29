import { clamp, ease } from './math.mjs';

export const landing = .665;

// The shutter closes on the same point the sparks leave. Keep the forest
// moving through that overlap, including when the user reverses the shot.
export function forestShot(t) {
  const shutter = ease(t, 0, .165);
  const flash = ease(t, .095, .154) * (1 - ease(t, .154, .215));
  const reveal = ease(t, .115, .48);
  const fall = clamp((t - .49) / (landing - .49));
  const impact = clamp((t - landing) / .072);
  return {
    shutter,
    flash,
    span: 1 - ease(t, .135, .215),
    reveal,
    zoom: 1 + .34 * (1 - ease(t, .115, .82)),
    mist: ease(t, .14, .73),
    pool: ease(t, .24, .51) * (1 - ease(t, .67, .86)),
    arrival: ease(t, .49, .56),
    fall,
    hit: Math.sin(impact * Math.PI) * (1 - impact),
    burst: ease(t, landing, .8),
    title: ease(t, .69, .86),
    links: ease(t, .79, .92)
  };
}
