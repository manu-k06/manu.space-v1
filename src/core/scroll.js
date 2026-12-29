import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { createDescent, flightEnd } from './descent.mjs';
import { frameAt, remapScroll, workStart } from './timeline.mjs';

const scenes = new Set();
const painters = new Set();
let requestFrame;
let dirty = true;

// Workers may finish loading while the scroll position is stationary.
export function wakeScenes() {
  dirty = true;
  requestFrame?.();
}

export function onScene(update) {
  scenes.add(update);
  wakeScenes();
  return () => scenes.delete(update);
}

export function onPaint(paint) {
  painters.add(paint);
  requestFrame?.();
  return () => painters.delete(paint);
}

function observeLayout(invalidate) {
  const track = document.querySelector('.flight');
  const stage = track.firstElementChild;
  const work = document.getElementById('work');
  const copy = document.querySelector('.about-copy');
  const observer = new ResizeObserver(invalidate);
  for (const element of [stage, track, work, copy]) observer.observe(element);

  function measure(reduced) {
    const y = window.scrollY;
    const viewport = stage.offsetHeight || innerHeight;
    const origin = track.getBoundingClientRect().top + y;
    const workY = work.getBoundingClientRect().top + y;
    const unit = reduced ? viewport : (workY - origin) / workStart;
    const layout = {
      unit,
      origin, workY,
      travel: (workY - origin) / flightEnd,
      aspect: stage.clientWidth / viewport,
      readSpace: reduced ? 0 : Math.max(0, copy.offsetHeight - unit),
      viewport,
      reduced
    };
    work.parentElement.style.setProperty('--read-space', layout.readSpace + 'px');
    return layout;
  }

  return { measure, disconnect: () => observer.disconnect() };
}

export function startScrolling() {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const geometry = observeLayout(invalidate);
  let layout, lenis, advance;
  let measureAgain = false;
  let touching = false;
  let coasting = false;
  let coastTimer;
  let frame, lastY, lastTime;
  let clock = 0;

  function schedule() {
    if (frame == null && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function invalidate() {
    measureAgain = true;
    schedule();
  }

  function configure() {
    lenis?.destroy();
    advance = createDescent();
    lenis = motion.matches ? null : new Lenis({
      autoRaf: false,
      lerp: .135,
      syncTouch: false,
      // Do not queue wheel momentum behind the opening overlay.
      virtualScroll: () => !document.documentElement.classList.contains('opening-active'),
      prevent: node => node.tagName === 'DIALOG'
    });
    lenis?.on('virtual-scroll', schedule);
    invalidate();
  }

  function readScroll() {
    if (!lenis) return window.scrollY;
    if (lenis.isAnimating && document.querySelector('dialog[open]')) lenis.reset();
    lenis.raf(clock);
    if (lenis.isAnimating) schedule();

    const y = window.scrollY;
    const { origin, travel } = layout;
    if (travel <= 0) return y;
    const position = (y - origin) / travel;
    const end = flightEnd;
    const floor = advance(position, clock, end, touching || coasting);
    if (floor == null) return y;
    if (floor < end) schedule();

    // Preserve a faster wheel gesture until gravity overtakes its target.
    const next = origin + floor * travel;
    if (floor <= position || (lenis.isAnimating && lenis.targetScroll >= next)) return y;
    if (next - y > .5 || floor === end) lenis.scrollTo(next, { immediate: true });
    return next;
  }

  function tick(now) {
    frame = undefined;
    if (document.hidden) return;
    const begin = import.meta.env.MODE === 'profile' ? performance.now() : 0;
    if (measureAgain) {
      measureAgain = false;
      const previous = layout;
      layout = geometry.measure(motion.matches);
      if (lenis && !previous.reduced && lastY != null && previous.unit > 0 &&
          Math.abs(previous.unit - layout.unit) > .5) {
        lenis.resize();
        lenis.scrollTo(remapScroll(lastY, previous, layout), { immediate: true });
      }
      dirty = true;
    }

    // Use the display cadence. Never replay time spent asleep or jump to
    // the end of a gesture when the browser misses a long frame.
    clock += lastTime == null ? 1000 / 60 : Math.min(100, now - lastTime);
    const y = readScroll();
    if (dirty || y !== lastY) {
      dirty = false;
      lastY = y;
      const state = frameAt(y, layout);
      for (const update of scenes) update(state);
    }
    // All DOM updates finish before any renderer receives this camera.
    for (const paint of painters) if (paint(now)) schedule();
    lastTime = frame == null ? undefined : now;
    if (import.meta.env.MODE === 'profile') window.profileFrame?.(performance.now() - begin);
  }

  function sleep() {
    if (frame != null) cancelAnimationFrame(frame);
    frame = lastTime = undefined;
  }

  function visibilityChanged() {
    if (document.hidden) sleep();
    else invalidate();
  }

  function resetMomentum(event) {
    if (event.target.closest?.('a[href^="#"],dialog')) lenis?.reset();
  }

  const events = new AbortController();
  const { signal } = events;
  requestFrame = schedule;
  // Let native momentum finish before the automatic descent takes over.
  function onScroll() {
    schedule();
    if (!coasting) return;
    clearTimeout(coastTimer);
    coastTimer = setTimeout(() => {
      coasting = false;
      schedule();
    }, 90);
  }
  function onTouch(event) {
    touching = event.touches.length > 0;
    coasting = !touching;
    clearTimeout(coastTimer);
    onScroll();
  }
  for (const type of ['touchstart', 'touchend', 'touchcancel']) {
    window.addEventListener(type, onTouch, { passive: true, signal });
  }
  window.addEventListener('scroll', onScroll, { passive: true, signal });
  // ResizeObserver tracks changes to the actual stage, not browser chrome.
  document.addEventListener('visibilitychange', visibilityChanged, { signal });
  document.addEventListener('click', resetMomentum, { signal });
  motion.addEventListener('change', configure, { signal });
  configure();
  // Establish the correct anchor positions before App resolves a deep link.
  layout = geometry.measure(motion.matches);
  measureAgain = false;
  dirty = true;

  return () => {
    requestFrame = undefined;
    events.abort();
    clearTimeout(coastTimer);
    sleep();
    geometry.disconnect();
    lenis?.destroy();
  };
}
