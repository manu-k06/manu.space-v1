import { forestStart, runStart, galleryEnd, orbitStart, india, landing, exitLength } from './timeline.mjs';

// Positions relative to Work. Aim for a fully revealed project, not the
// transition that starts its section. Keep the timed descent uninterrupted.
const shots = [
  0,
  forestStart * .8,
  runStart + .1,
  (galleryEnd + orbitStart) / 2,
  orbitStart + (india - orbitStart) * .75,
  landing
];

export function mobileStop(start, target, layout) {
  const { origin, workY, unit, readSpace, reduced } = layout;
  const delta = target - start;
  if (reduced || unit <= 0 || Math.abs(delta) < 12) return;

  const about = workY + landing * unit;
  if (target > about && target < about + readSpace) return;

  const direction = Math.sign(delta);
  const stops = [origin, ...shots.map(d => workY + d * unit), about + readSpace + exitLength * unit];
  for (const stop of stops) {
    // Never trap a short swipe leaving a stop. Allow a small overshoot
    // only when the swipe started well away from that same position.
    const gap = (stop - target) * direction;
    if (gap > .36 * unit || gap < -.13 * unit) continue;
    if (gap < 0 && Math.abs(stop - start) < .2 * unit) continue;
    if (stop === workY && target < workY) continue;
    return stop;
  }
}
