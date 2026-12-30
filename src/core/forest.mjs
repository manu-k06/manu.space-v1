import { clamp, ease, progress } from './math.mjs';

export const controlsEnd = .045;
export const filmEnd = .41;
export const landing = .715;

// The backgrounds overlap, but the ranger belongs entirely to the forest.
export function forestShot(t) {
  const impact = clamp((t - landing) / .075);
  const fall = progress(t, filmEnd, landing);
  return {
    lift: ease(t, 0, filmEnd),
    reveal: ease(t, .22, .55),
    zoom: 1 + .22 * (1 - ease(t, .32, .82)),
    mist: ease(t, .22, .74),
    haze: ease(t, .09, .35) * (1 - ease(t, .42, .68)),
    pool: ease(t, .49, .68) * (1 - ease(t, landing, .86)),
    arrival: ease(fall, 0, .32),
    fall,
    hit: Math.sin(impact * Math.PI) * (1 - impact),
    burst: ease(t, landing, .835),
    title: ease(t, .74, .89),
    links: ease(t, .81, .94)
  };
}
