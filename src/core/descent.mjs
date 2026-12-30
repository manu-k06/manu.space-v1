import { progress } from './math.mjs';

// Time in seconds, scroll position and velocity in viewport-travel units/s.
// Match velocity across cuts so the camera never pauses at a keyframe.
export const flightEnd = 1.061;
export const captureAt = .795;
export const blackout = .925;
export const firstLight = .933;
export const descentSeconds = 6.5;
const descent = [
  [0,captureAt,.018],
  [1.45,.865,.065],
  [2.65,blackout,.032],
  [2.9,firstLight,.032],
  [4.62,.993,.046],
  [descentSeconds,flightEnd,0]
];

// Cubic Hermite interpolation joins adjacent positions at the specified
// velocities. The final position comes from the actual measured anchor.
export function trajectory(seconds, landing) {
  for (let i = 1; i < descent.length; i++) {
    const [startTime, start, startVelocity] = descent[i - 1];
    const [endTime, position, endVelocity] = descent[i];
    if (seconds > endTime) continue;

    const t = progress(seconds, startTime, endTime);
    const end = i === descent.length - 1 ? landing : position;
    const velocity = startVelocity * (1 - t) - endVelocity * t;
    return start + (end - start) * t * t * (3 - 2 * t)
      + (endTime - startTime) * t * (1 - t) * velocity;
  }
  return landing;
}

// Invert the monotone curve when a swipe joins the pull partway through.
export function elapsedAt(scroll, landing) {
  let lo = 0;
  let hi = descent.at(-1)[0];
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (trajectory(mid, landing) < scroll) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Track one crossing. Reversing out of Work must not start a second pull.
// If a swipe overtakes the camera, continue at the new point on the curve.
export function createDescent() {
  let armed = true;
  let previous;
  let startedAt;

  return function advance(position, now, end, manual = false) {
    const crossed = previous == null || previous < captureAt;
    previous = position;

    // Allow for integer scroll positions at the anchor.
    if (position <= 0 || position >= end - .00015) {
      startedAt = undefined;
      armed = position <= 0;
      return;
    }

    if (manual) {
      // Resume from the finger's final position without accumulating time.
      if (startedAt != null) armed = true;
      startedAt = undefined;
      if (position < .7) armed = true;
      if (armed) previous = undefined;
      return;
    }

    if (startedAt == null) {
      if (position < .7) armed = true;
      if (!armed || !crossed || position < captureAt) return;
      startedAt = now - elapsedAt(position, end) * 1000;
      armed = false;
    }

    const floor = trajectory((now - startedAt) / 1000, end);
    if (position > floor) {
      startedAt = now - elapsedAt(position, end) * 1000;
      return position;
    }
    if (floor >= end) startedAt = undefined;
    return floor;
  };
}
