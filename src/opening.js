import { preloadScenes, warmProjects, warmScenes } from './core/sceneImages';
import { deviceQuality } from './core/quality.mjs';
import { createReadiness } from './core/readiness.mjs';

// Prepare the second WebGL context under the loader. Starting it halfway
// through the cloud pass can block the flight GPU for multiple frames.
const motion = matchMedia('(prefers-reduced-motion: reduce)');
export const warmEarth = (innerWidth >= 1024 || (preloadScenes && deviceQuality().texture === 4096)) &&
  !navigator.connection?.saveData &&
  (navigator.deviceMemory ?? 8) >= 4 && !motion.matches;

// Fetch both scenes in parallel, but let the first complete flight frame
// reach the screen before allocating the second WebGL context on phones.
let releaseEarth;
export const flightReady = new Promise(resolve => { releaseEarth = resolve; });
let covered = false;
export const flightCovered = () => covered;

function startOpening() {
  const screen = document.getElementById('opening');
  if (!screen) return;
  const root = document.getElementById('root');
  root.inert = true;
  document.documentElement.classList.add('opening-active');
  screen.classList.add('started');
  const readiness = createReadiness(warmEarth, preloadScenes);
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const bar = screen.querySelector('.opening-track i');
  const label = screen.querySelector('.opening-meter span');
  const mark = screen.querySelector('.opening-mark');
  let frame, animation, removal;
  let state = 'loading';
  const deadline = setTimeout(reveal, preloadScenes ? 20000 : 3500);

  function dispose() {
    if (state === 'done') return;
    state = 'done';
    covered = false;
    releaseEarth();
    lifetime.abort();
    clearTimeout(deadline);
    clearTimeout(removal);
    cancelAnimationFrame(frame);
    animation?.cancel();
    document.documentElement.classList.remove('opening-active');
    root.inert = false;
    screen.remove();
    notify = undefined;
    if (import.meta.env.MODE === 'profile') performance.mark('opening:end');
  }

  function progress(percent) {
    label.textContent = percent + '%';
    bar.style.transform = 'scaleX(' + percent / 100 + ')';
  }

  function reveal() {
    if (state === 'revealing' || state === 'done') return;
    clearTimeout(deadline);
    cancelAnimationFrame(frame);
    const brand = document.querySelector('.scene-nav .brand');
    if (!brand || scrollY > 0 || document.hidden || motion.matches || !mark.animate) return dispose();

    state = 'revealing';
    covered = false;
    releaseEarth();
    // Measure once. The overlay wordmark lands on the real header link.
    const from = mark.getBoundingClientRect();
    const to = brand.getBoundingClientRect();
    const x = to.left - from.left + (to.width - from.width) / 2;
    const y = to.top - from.top + (to.height - from.height) / 2;
    progress(100);
    screen.classList.add('revealing');
    if (import.meta.env.MODE === 'profile') performance.mark('opening:reveal');
    animation = mark.animate([
      { transform: 'translate3d(0,0,0) scale(1)' },
      { transform: `translate3d(${x}px,${y}px,0) scale(${to.width / from.width})` }
    ], { delay: 260, duration: 970, easing: 'cubic-bezier(.68,0,.14,1)', fill: 'both' });
    // Release the overlay on the last entrance animation. The deadline
    // also covers stylesheet overrides or a cancelled CSS animation.
    const heading = document.querySelector('.hero h1');
    heading.addEventListener('animationend', event => {
      if (event.target === heading && event.animationName === 'arrive') dispose();
    }, { signal });
    removal = setTimeout(dispose, 1900);
  }

  function settle(now) {
    // Resume flight before the stability check, under the opaque overlay.
    covered = false;
    if (readiness.settled(now)) reveal();
    else frame = requestAnimationFrame(settle);
  }

  function report(name, fraction) {
    if (state !== 'loading') return;
    if (name === 'sky') {
      covered = true;
      releaseEarth();
    }
    if (import.meta.env.MODE === 'profile') performance.mark('opening:' + name);
    const { percent, ready } = readiness.report(name, fraction);
    progress(percent);
    if (ready) {
      state = 'settling';
      if (warmProjects) prepareCinema();
      else frame = requestAnimationFrame(settle);
    }
  }

  function prepareCinema() {
    const reels = root.querySelectorAll('.cf-reel');
    let index = 0;
    // Separate the gradients, poster uploads and app preview. The CSS
    // releases every layer if the opening is interrupted mid-batch.
    screen.classList.add('posters-ready');
    function nextBatch() {
      const end = Math.min(index + 3, reels.length);
      while (index < end) reels[index++].classList.add('primed');
      if (index < reels.length) {
        frame = requestAnimationFrame(nextBatch);
        return;
      }
      frame = requestAnimationFrame(() => {
        screen.classList.add('preview-ready');
        frame = requestAnimationFrame(settle);
      });
    }
    frame = requestAnimationFrame(nextBatch);
  }

  // Keep the lock through the wordmark landing. Explicit navigation and
  // page restoration must always be able to leave the opening.
  for (const event of ['hashchange', 'pagehide']) {
    window.addEventListener(event, dispose, { signal });
  }
  window.addEventListener('scroll', () => { if (scrollY > 0) dispose(); }, { passive: true, signal });
  const initialWidth = innerWidth;
  window.addEventListener('resize', () => {
    if (state === 'revealing' && innerWidth !== initialWidth) dispose();
  }, { signal });
  motion.addEventListener('change', dispose, { signal });
  document.fonts.load('500 32px Inter').then(() => report('type'), () => report('type'));
  if (import.meta.hot) import.meta.hot.dispose(dispose);
  return report;
}

let notify = startOpening();
if (!notify) releaseEarth();
warmScenes(prepared);

export function prepared(name, fraction) {
  notify?.(name, fraction);
}
