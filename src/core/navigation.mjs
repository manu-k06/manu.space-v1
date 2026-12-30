// Keep long journeys readable, with a steady middle and smooth braking.
// The unit is a scene distance so phones and desktops get the same timing.
export function navigationDuration(units) {
  return Math.min(6.5, .85 + .95 * Math.sqrt(Math.abs(units)) + .04 * Math.abs(units));
}

export function navigationEase(t) {
  const ramp = .23;
  const edge = Math.min(t, 1 - t);
  const u = edge / ramp;
  const distance = (edge < ramp ? ramp * u ** 3 * (1 - .5 * u) : edge - ramp / 2) / (1 - ramp);
  return t < .5 ? distance : 1 - distance;
}
