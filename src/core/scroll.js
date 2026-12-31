import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { mobileStop } from './mobileScroll.mjs';
import { createDescent, flightEnd } from './descent.mjs';
import { coverScene } from './navigationEffects';
import { navigationShot, navigationEase } from './navigation.mjs';
import { frameAt, pullbackPosition, remapScroll, workStart } from './timeline.mjs';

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
    const routeScale = Number(getComputedStyle(work).getPropertyValue('--route-scale')) || 1;
    const layout = {
      unit,
      origin, workY,
      travel: (workY - origin) / flightEnd,
      aspect: stage.clientWidth / viewport,
      readSpace: reduced ? 0 : Math.max(0, copy.offsetHeight - unit / routeScale),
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
  const mobile = matchMedia('(pointer: coarse) and (max-width: 1024px)');
  const geometry = observeLayout(invalidate);
  let layout, lenis, advance;
  let measureAgain = false;
  let touching = false;
  let coasting = false;
  let coastTimer;
  let swipeStart, releasedFrom;
  let frame, lastY, lastTime;
  let clock = 0;
  let clearTransition = null;
  let departing = false;

  function schedule() {
    if (frame == null && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function invalidate() {
    measureAgain = true;
    schedule();
  }

  function configure() {
    cancelNavigation();
    swipeStart = releasedFrom = undefined;
    lenis?.destroy();
    advance = createDescent();
    lenis = motion.matches ? null : new Lenis({
      autoRaf: false,
      lerp: .135,
      // Let Lenis handle vertical swipes before Chrome resizes the viewport.
      syncTouch: matchMedia('(pointer: coarse)').matches,
      touchMultiplier: mobile.matches ? 1.484 : 1,
      // Don't turn pinch gestures or input behind the loader into momentum.
      virtualScroll: ({ event }) => !(event.touches?.length > 1) &&
        !document.documentElement.classList.contains('opening-active'),
      prevent: node => node.tagName === 'DIALOG'
    });
    lenis?.on('virtual-scroll', schedule);
    invalidate();
  }

  function readScroll() {
    if (!lenis) return window.scrollY;
    if (lenis.isAnimating && document.querySelector('dialog[open]')) lenis.reset();
    // Lenis has now included release momentum in the projected endpoint.
    if (releasedFrom != null) {
      const stop = mobileStop(releasedFrom, lenis.targetScroll, layout);
      releasedFrom = undefined;
      if (stop != null && !clearTransition && !document.querySelector('dialog[open]')) {
        lenis.scrollTo(stop, { lerp: .18, programmatic: false });
      }
    }
    lenis.raf(clock);
    if (lenis.isAnimating) schedule();

    const y = window.scrollY;
    const { origin, travel } = layout;
    if (travel <= 0) return y;
    const position = (y - origin) / travel;
    const end = flightEnd;
    // A link owns the whole crossing. Gravity must not race the tween
    // or pull a reverse trip back into Work.
    const floor = advance(position, clock, end, touching || coasting || !!clearTransition);
    if (floor == null) return y;
    if (floor < end) schedule();

    // Preserve a faster wheel gesture until gravity overtakes its target.
    const next = origin + floor * travel;
    if (floor <= position || (lenis.isAnimating && lenis.targetScroll >= next)) return y;
    // The trajectory already supplies the easing. Let Lenis observe native
    // positions instead of resetting its animation and firing scrollend
    // on every frame. Only take over a wheel tween once gravity passes it.
    if (next - y > .5 || floor === end) {
      if (lenis.isAnimating) lenis.reset();
      window.scrollTo({ top: next, behavior: 'instant' });
    }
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
        cancelNavigation();
        lenis.resize();
        lenis.scrollTo(remapScroll(lastY, previous, layout), { immediate: true });
      }
      dirty = true;
    }

    // Use the display cadence. Never replay time spent asleep or jump to
    // the end of a gesture when the browser misses a long frame.
    const elapsed = lastTime == null ? 1000 / 60 : Math.min(100, now - lastTime);
    clock += elapsed;
    const target = readScroll();
    const y = (touching || coasting) && !clearTransition
      ? pullbackPosition(target, lastY, layout, elapsed)
      : target;
    if (y !== target) schedule();
    if (dirty || y !== lastY) {
      dirty = false;
      lastY = y;
      const state = frameAt(y, layout);
      for (const update of scenes) update(state);
    }
    // All DOM updates finish before any renderer receives this camera.
    for (const paint of painters) if (paint(now, departing)) schedule();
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

  function cancelNavigation() {
    if (!clearTransition) return;
    departing = false;
    clearTransition();
    clearTransition = null;
    schedule();
    lenis?.reset();
  }

  function navigate(event) {
    if (event.target.closest?.('dialog')) {
      cancelNavigation();
      lenis?.reset();
      return;
    }
    const link = event.target.closest?.('a[href^="#"]');
    if (!link || !lenis || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
        link.target || link.hasAttribute('download')) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    const shot = navigationShot(target.id, layout);
    if (!shot) return;
    event.preventDefault();
    cancelNavigation();
    releasedFrom = undefined;
    lenis.reset();

    function finish() {
      clearTransition?.();
      clearTransition = null;
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }

    if (Math.abs(target.getBoundingClientRect().top) < 1) return finish();
    departing = true;
    clearTransition = coverScene(target.id, shot, () => {
      departing = false;
      // Jump only under full cover. From here, the real scene position
      // tracks the entrance, so a gesture can take over at any frame.
      const end = target.getBoundingClientRect().top + window.scrollY;
      lenis.scrollTo(end - shot.distance, { immediate: true });
      if (shot.distance) {
        lenis.scrollTo(end, {
          duration: shot.arrival / 1000,
          easing: navigationEase,
          onComplete: finish
        });
      }
      schedule();
    }, finish);
  }

  const events = new AbortController();
  const { signal } = events;
  requestFrame = schedule;
  // Let swipe momentum finish before the automatic descent takes over.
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
    releasedFrom = undefined;
    if (event.type === 'touchstart') {
      swipeStart = event.touches.length === 1 && lenis && mobile.matches &&
        !event.target.closest?.('dialog') ? window.scrollY : undefined;
    } else {
      if (event.type === 'touchend' && !touching) releasedFrom = swipeStart;
      swipeStart = undefined;
    }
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
  document.addEventListener('click', navigate, { signal });
  window.addEventListener('popstate', cancelNavigation, { signal });
  for (const type of ['wheel', 'touchstart', 'pointerdown']) {
    window.addEventListener(type, cancelNavigation, { passive: true, capture: true, signal });
  }
  document.addEventListener('keydown', event => {
    if (['Escape','Home','End','PageDown','PageUp','ArrowDown','ArrowUp',' '].includes(event.key)) {
      cancelNavigation();
    }
  }, { signal });
  motion.addEventListener('change', configure, { signal });
  mobile.addEventListener('change', configure, { signal });
  configure();
  // Establish the correct anchor positions before App resolves a deep link.
  layout = geometry.measure(motion.matches);
  measureAgain = false;
  dirty = true;

  return () => {
    cancelNavigation();
    requestFrame = undefined;
    events.abort();
    clearTimeout(coastTimer);
    sleep();
    geometry.disconnect();
    lenis?.destroy();
  };
}
