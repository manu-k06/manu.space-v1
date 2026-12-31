import test from 'node:test';
import assert from 'node:assert/strict';
import { mobileStop } from '../src/core/mobileScroll.mjs';
import { landing, exitLength, projectAt, orbitStart, galleryEnd } from '../src/core/timeline.mjs';

const layout = { unit: 600, workY: 4500, origin: 0, readSpace: 250 };
const at = d => layout.workY + d * layout.unit;
const stop = (a,b) => mobileStop(at(a), at(b), layout);

test('mobile stops show usable projects in both directions', () => {
  const cinema = stop(0,1);
  const runner = stop(4,3);
  const gallery = stop(5,6.2);
  const shot = y => projectAt((y - layout.workY) / layout.unit);
  assert.ok(shot(cinema).interactive);
  assert.ok(shot(runner).runnerActive);
  assert.equal(shot(gallery).gallery,1);
  assert.ok(gallery > at(galleryEnd) && gallery < at(orbitStart));
  assert.equal(stop(7,6.6),gallery);
});

test('taps, leaving a stop, long flings and the timed descent stay free', () => {
  assert.equal(stop(1,1.01),undefined);
  assert.equal(stop(1.2,1.29),undefined);
  assert.equal(stop(0,4.8),undefined);
  assert.equal(stop(-1,-.1),undefined);
  assert.equal(mobileStop(4500,5100,{...layout,reduced:true}),undefined);
});

test('keep extra About reading space and align Contact after it', () => {
  assert.equal(stop(12,13),at(landing));
  assert.equal(stop(13,13.2),undefined);
  const end = at(landing + exitLength) + layout.readSpace;
  assert.equal(mobileStop(end-500,end-130,layout),end);
  assert.equal(mobileStop(420,100,layout),0);
});
