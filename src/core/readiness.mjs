// Percentages describe completed preparation steps, not downloaded bytes.
// The last step is reserved for a short run of on-time display frames.
export function createReadiness(warmEarth, artwork = false) {
  const steps = new Map([['type', 0], ['lens', 0], ['sky', 0]]);
  if (artwork) steps.set('artwork', 0);
  if (warmEarth) steps.set('earth', 0);
  let previousTime;
  let steadyFrames = 0;

  function report(name, fraction = 1) {
    if (steps.has(name) && Number.isFinite(fraction)) {
      steps.set(name, Math.min(1, Math.max(steps.get(name), fraction)));
    }
    const completed = [...steps.values()].reduce((a, b) => a + b, 0);
    return {
      percent: Math.floor(100 * completed / (steps.size + 1)),
      ready: completed === steps.size
    };
  }

  function settled(now) {
    const elapsed = now - previousTime;
    previousTime = now;
    steadyFrames = elapsed > 0 && elapsed <= 20 ? steadyFrames + 1 : 0;
    return steadyFrames >= 5;
  }

  return { report, settled };
}
