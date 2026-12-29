export const clamp = value => Math.min(1, Math.max(0, value));
export const mix = (a, b, t) => a + (b - a) * t;

export function progress(value, start, end) {
  return clamp((value - start) / (end - start));
}

export function ease(value, start = 0, end = 1) {
  const t = progress(value, start, end);
  return t * t * (3 - 2 * t);
}
