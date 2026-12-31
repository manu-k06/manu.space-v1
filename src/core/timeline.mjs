import { controlsEnd, filmEnd } from './forest.mjs';
import { clamp, ease, progress } from './math.mjs';
import { captureAt, flightEnd } from './descent.mjs';

// Physical scroll distances in viewport heights. The flight and the project
// stage overlap by one viewport. All later anchors are relative to Work.
export const workStart = 7.5;
export const preroll = 1.1;
export const forestStart = 1.5;
// Keep the transition short without changing the length of later shots.
export const runStart = forestStart + 1.1;
export const galleryStart = runStart + 1.5;
export const galleryEnd = galleryStart + 2.25;
export const orbitStart = galleryEnd + .25;
export const india = orbitStart + 3.1;
export const landing = india + 3.4;
export const exitLength = 3;
export const runnerStop = runStart + .1;
export const galleryStop = (galleryEnd + orbitStart) / 2;
export const galleryFadeEnd = .32;
export const earthPreload = runStart + .35;

const svh = height => Math.round(height * 10000) / 100 + 'svh';
export const layoutStyle = Object.freeze({
  '--flight-height': svh(workStart),
  '--project-height': svh(landing),
  '--exit-length': svh(exitLength)
});

// Cubic Hermite timing with endpoint speeds relative to a linear scrub.
// No time or direction state: identical scroll positions give identical shots.
function pace(t, startSpeed, endSpeed) {
  return t + t * (1 - t) * ((startSpeed - 1) * (1 - t) + (1 - endSpeed) * t);
}

function flightAt(position) {
  // Keep the timed capture in its original coordinates, including blackout.
  if (position >= captureAt) return Math.min(position, flightEnd);
  return captureAt * pace(clamp(position / captureAt), .88, .7);
}

// A direct jump between Home and orbit never exposes a project. Keep
// the existing surfaces until the camera actually approaches the stage.
export function projectRegion(distance, orbit, previous, reduced) {
  if (reduced) return 'active';
  if (distance < -preroll) return previous === 'orbit' ? 'orbit' : 'flight';
  if (orbit >= galleryFadeEnd) return previous === 'flight' ? 'flight' : 'orbit';
  return 'active';
}

export function projectAt(distance, reduced = false, settled = false, preparing = false) {
  const entered = distance >= -preroll;
  const cinema = reduced ? 1 : pace(progress(distance, 0, forestStart), .8, .55);
  const forest = pace(progress(distance, forestStart, runStart), .95, .55);
  const gallery = pace(progress(distance, galleryStart, galleryEnd), .83, .6);
  // Only release the poster layers once the camera has stopped or the
  // swipe has carried us far enough to need the forest behind the film.
  const loadGallery = reduced || distance > .8;
  const previewRested = settled && loadGallery;
  const showForest = reduced || cinema >= .8 || previewRested;
  return {
    cinema,
    forest,
    gallery,
    // Keep both encounters in sync with the runner and the moving ground.
    run: pace(progress(distance, runStart, galleryStart), .83, .83),
    interactive: cinema > .36 && forest < controlsEnd,
    runnerActive: reduced || (forest >= .83 && gallery === 0),
    visible: entered && gallery < .24,
    inCinema: entered && forest < filmEnd,
    inPosters: entered && !showForest,
    leaving: distance > orbitStart + .2,
    // Start downloads in physical scroll space, independent of easing.
    // Prime decoded images and the mosaic without advancing the timeline.
    loadForest: preparing || reduced || distance > -preroll,
    loadGallery: preparing || loadGallery,
    // A continuous swipe must still prepare both scenes before the transition.
    showForest,
    renderGallery: preparing || reduced || cinema >= .92 || previewRested
  };
}

// Native touch can deliver several scroll steps in one frame. Smooth only
// the rendered camera, tapering to native positions outside the pullback.
// Keep lag bounded during flings and bypass jumps to unrelated sections.
export function pullbackPosition(target, previous, layout, elapsed) {
  const { workY, unit, reduced } = layout;
  if (previous == null || reduced || unit <= 0) return target;
  const distance = (target - workY) / unit;
  if (distance <= galleryEnd || distance >= india) return target;
  const delta = target - previous;
  if (Math.abs(delta) > unit * .3) return target;
  const weight = ease(distance, galleryEnd, orbitStart) *
    (1 - ease(distance, orbitStart + (india - orbitStart) * .45, india));
  const decay = Math.exp(-Math.min(elapsed, 1000 / 60) / 22);
  const lag = Math.min(Math.abs(delta) * decay, unit * .065) * weight;
  return lag < .25 ? target : target - Math.sign(delta) * lag;
}

export function returnPath(distance, portrait) {
  // Portrait swipes cover more of the route per pixel. Ease out of the
  // gallery more slowly, then meet the same India anchor at the same speed.
  const orbit = pace(progress(distance, orbitStart, india), portrait ? .65 : .8, 1.05);
  const descent = pace(progress(distance, india, landing), 1.15, .58);
  const pan = ease(descent, .755, .975);
  return {
    t: orbit + descent,
    x: portrait ? 0 : .235 * pan,
    y: portrait ? -.315 * pan : 0,
    descent, pan
  };
}

export function departurePath(distance, portrait) {
  const path = returnPath(distance, portrait);
  const exit = pace(progress(distance, landing, landing + exitLength), .65, .55);
  const center = ease(exit, .11, .46);
  const lift = ease(exit, .58, .91);
  return {
    ...path, exit,
    t: path.t + exit,
    x: path.x * (1 - center),
    y: path.y * (1 - center) - lift * (portrait ? .273 : .285)
  };
}

// Read the extra copy on short displays without advancing the camera.
// All scenes receive the same position, even during a reverse scroll.
export function frameAt(y, layout) {
  const { origin, travel, workY, viewport, aspect, readSpace, reduced } = layout;
  const portrait = aspect <= .95;
  const unit = layout.unit ?? viewport;
  const read = Math.min(readSpace, Math.max(0, y - workY - landing * unit));
  const distance = reduced ? 0 : (y - workY - read) / unit;
  const flight = reduced || travel <= 0 ? 0 : flightAt((y - origin) / travel);
  return {
    flight, distance, read, viewport, aspect, portrait, reduced,
    camera: departurePath(reduced ? landing : distance, portrait)
  };
}

// Restore the same shot after a rotation or window resize. Reading time
// between About and Contact is measured separately from camera travel.
export function remapScroll(y, before, after) {
  const start = before.workY + landing * before.unit;
  const nextStart = after.workY + landing * after.unit;
  if (y <= start) {
    return after.origin + (y - before.origin) * after.unit / before.unit;
  }
  const extra = y - start;
  if (extra < before.readSpace) return nextStart + extra * after.readSpace / before.readSpace;
  return nextStart + after.readSpace + (extra - before.readSpace) * after.unit / before.unit;
}
