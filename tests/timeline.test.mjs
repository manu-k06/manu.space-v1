import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutStyle, frameAt, pullbackPosition, projectRegion, projectAt, workStart, forestStart, runStart, galleryStart, galleryEnd, orbitStart, india, landing, exitLength } from '../src/core/timeline.mjs';
import { captureAt, flightEnd } from '../src/core/descent.mjs';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} != ${b}`);
const layout = {
  origin: 0, viewport: 800, aspect: 1.75, workY: 6000,
  travel: 6000 / flightEnd, readSpace: 0, reduced: false
};

test('the pinned route ends at 23.6 screens, excluding extra reading space', () => {
  close(workStart + landing + exitLength, 23.6);
  assert.equal(layoutStyle['--flight-height'], '750svh');
  assert.equal(layoutStyle['--project-height'], '1310svh');
  assert.equal(layoutStyle['--exit-length'], '300svh');
});

test('only the forest transition is compressed', () => {
  close(forestStart, 1.5);
  close(runStart - forestStart, 1.1);
  close(galleryStart - runStart, 1.5);
  close(galleryEnd - galleryStart, 2.25);
  close(orbitStart - galleryEnd, .25);
  close(india - orbitStart, 3.1);
  close(landing - india, 3.4);
});

test('all project shots remain reversible and slow before each cut', () => {
  for (const [key, start, end] of [
    ['cinema', 0, forestStart], ['forest', forestStart, runStart],
    ['run', runStart, galleryStart], ['gallery', galleryStart, galleryEnd]
  ]) {
    const sample = t => projectAt(start + (end - start) * t)[key];
    const forward = Array.from({length: 1001}, (_, i) => sample(i / 1000));
    close(forward[0], 0);
    close(forward.at(-1), 1);
    assert.ok(sample(.55) - sample(.45) > sample(1) - sample(.9));
    for (let i = 1000; i > 0; i--) {
      assert.equal(sample(i / 1000), forward[i]);
      const step = forward[i] - forward[i - 1];
      assert.ok(step > 0 && step < .0015);
    }
  }
});

test('the manual approach joins the original timed pull without skipping any positions', () => {
  let previous = 0;
  for (let i = 1; i <= 1000; i++) {
    const position = captureAt * i / 1000;
    const current = frameAt(position * layout.travel, layout).flight;
    assert.ok(current > previous && current - previous < .001);
    previous = current;
  }
  close(previous, captureAt);
  for (const p of [.8, .925, .948, 1, flightEnd]) {
    close(frameAt(p * layout.travel, layout).flight, p);
  }
});

test('camera holds at Kerala throughout extra reading space on short screens', () => {
  const mobile = { ...layout, readSpace: 135, aspect: .6 };
  const about = layout.workY + landing * layout.viewport;
  for (const read of [0, 27, 135, 56, 0]) {
    const frame = frameAt(about + read, mobile);
    assert.equal(frame.read, read);
    assert.equal(frame.camera.t, 2);
    assert.equal(frame.camera.y, -.315);
    assert.equal(frame.camera.exit, 0);
  }
  const contact = frameAt(about + 135 + exitLength * layout.viewport, mobile);
  assert.equal(contact.camera.t, 3);
  assert.equal(contact.camera.exit, 1);
});

test('flight stops at Work, and reduced motion exposes the static sections', () => {
  assert.equal(frameAt(-20, layout).flight, 0);
  assert.equal(frameAt(layout.workY + 1, layout).flight, flightEnd);
  const frame = frameAt(9000, { ...layout, reduced: true });
  assert.equal(frame.flight, 0);
  assert.equal(frame.camera.t, 2);
  assert.equal(frame.distance, 0);
  assert.equal(projectAt(0, true).cinema, 1);
});

test('project controls and image loading track their respective shots', () => {
  assert.equal(projectAt(-1.11).visible, false);
  assert.equal(projectAt(-1.1).visible, true);
  assert.equal(projectAt(.3).loadForest, true);
  assert.equal(projectAt(.3).interactive, false);
  assert.equal(projectAt(.75).interactive, true);
  assert.equal(projectAt(.75).inPosters, true);
  assert.equal(projectAt(1, false, true).inPosters, false);
  assert.equal(projectAt(1.7).interactive, false);
  assert.equal(projectAt(2.2).loadGallery, true);
  assert.equal(projectAt(2.5).inCinema, false);
  assert.equal(projectAt(runStart).runnerActive, true);
  assert.equal(projectAt(galleryStart + .01).runnerActive, false);
  assert.equal(projectAt(galleryStart + .7).visible, false);
  assert.equal(projectAt(orbitStart + .3).leaving, true);
});

test('the Cineforge zoom defers hidden paints but a fast swipe still prepares both scenes', () => {
  const zoom = projectAt(.65, false, true);
  assert.equal(zoom.showForest, false);
  assert.equal(zoom.renderGallery, false);

  const moving = projectAt(1);
  assert.equal(moving.loadGallery, true);
  assert.equal(moving.showForest, false);
  assert.equal(moving.renderGallery, false);

  const paused = projectAt(1, false, true);
  assert.equal(paused.showForest, true);
  assert.equal(paused.renderGallery, true);
  assert.equal(projectAt(1.2).showForest, true);
  assert.equal(projectAt(1.2).renderGallery, false);
  assert.equal(projectAt(1.45).renderGallery, true);
  assert.equal(projectAt(0, true).renderGallery, true);
});

test('warming project assets leaves the opening camera and controls unchanged', () => {
  const cold = projectAt(-workStart);
  const warm = projectAt(-workStart, false, false, true);
  assert.deepEqual(warm, {
    ...cold,
    loadForest: true,
    loadGallery: true,
    renderGallery: true
  });
  assert.equal(warm.visible, false);
  assert.equal(warm.interactive, false);
  assert.equal(warm.showForest, false);
  assert.equal(warm.runnerActive, false);
});

test('touch pullback softens missed steps and settles exactly in either direction', () => {
  const mobile = { ...layout, unit: 640 };
  const start = mobile.workY + (orbitStart + .5) * mobile.unit;
  for (const direction of [-1, 1]) {
    const target = start + direction * 30;
    let y = pullbackPosition(target, start, mobile, 50);
    assert.ok(Math.abs(y - start) < 18 && Math.abs(y - start) > 0);
    for (let i = 0; i < 8; i++) {
      const next = pullbackPosition(target, y, mobile, 1000 / 60);
      assert.ok((next - y) * direction >= 0 && (target - next) * direction >= 0);
      y = next;
    }
    assert.equal(y, target);
  }
  assert.equal(pullbackPosition(start, start - 400, mobile, 16), start);
  assert.equal(pullbackPosition(start, start - 20, { ...mobile, reduced:true }, 16), start);
  for (const d of [galleryEnd, india, landing]) {
    const y = mobile.workY + d * mobile.unit;
    assert.equal(pullbackPosition(y, y + 20, mobile, 16), y);
  }
});

test('pullback damping follows elapsed time and limits camera lag on a fling', () => {
  const mobile = { ...layout, unit: 640 };
  const target = mobile.workY + (orbitStart + .6) * mobile.unit;
  const advance = (from, hz) => pullbackPosition(target, from, mobile, 1000 / hz);
  const start = target - 25;
  close(advance(start, 60), advance(advance(start, 120), 120));
  assert.ok(target - advance(target - 140, 60) < mobile.unit * .07);
  assert.equal(advance(undefined, 60), target);
});

test('Back to Top keeps hidden projects parked until the next approach', () => {
  assert.equal(projectRegion(-workStart, 0, 'orbit', false), 'orbit');
  assert.equal(projectRegion(-workStart, 0, 'flight', false), 'flight');
  assert.equal(projectRegion(-workStart, 0, undefined, false), 'flight');
  assert.equal(projectRegion(-.7, 0, 'orbit', false), 'active');
  assert.equal(projectRegion(0, 0, 'flight', false), 'active');
});

test('jumping over projects preserves the prepared state until the gallery returns', () => {
  assert.equal(projectRegion(landing, 2, 'flight', false), 'flight');
  assert.equal(projectRegion(landing, 2, 'active', false), 'orbit');
  assert.equal(projectRegion(landing, 2, undefined, false), 'orbit');
  assert.equal(projectRegion(galleryEnd, 0, 'flight', false), 'active');
  assert.equal(projectRegion(landing, 2, 'flight', true), 'active');
});
