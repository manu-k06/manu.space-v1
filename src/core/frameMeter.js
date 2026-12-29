// Opt-in local diagnostic. Sample callback timing independently of scene
// updates so a stationary section doesn't count as a stalled animation.
const meter = document.createElement('div');
meter.setAttribute('aria-hidden', 'true');
meter.style.cssText = `
  position:fixed;top:max(4px,env(safe-area-inset-top));left:50%;
  transform:translateX(-50%);z-index:9999;pointer-events:none;
  white-space:nowrap;padding:3px 7px;background:#000c;color:#fff;
  border-radius:4px;font:11px monospace`;
document.body.append(meter);

let start, previous, frames = 0, longest = 0;
function measure(now) {
  if (previous == null) {
    start = now;
  } else {
    longest = Math.max(longest, now - previous);
    frames++;
    if (now - start >= 1000) {
      const fps = Math.round(frames * 1000 / (now - start));
      meter.textContent = `${fps} fps · ${Math.round(longest)} ms max`;
      frames = longest = 0;
      start = now;
    }
  }
  previous = now;
  requestAnimationFrame(measure);
}
document.addEventListener('visibilitychange', () => {
  previous = undefined;
  frames = longest = 0;
});
requestAnimationFrame(measure);
