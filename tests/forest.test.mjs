import test from 'node:test';
import assert from 'node:assert/strict';
import { forestShot, landing } from '../src/core/forest.mjs';
import { forestStart, projectAt, runStart } from '../src/core/timeline.mjs';

test('the forest appears under the closing shutter and the flare ends early', () => {
  const start = forestShot(0);
  assert.equal(start.shutter, 0);
  assert.equal(start.flash, 0);
  assert.equal(start.reveal, 0);
  const overlap = forestShot(.155);
  assert.ok(overlap.shutter < 1 && overlap.flash > .95 && overlap.reveal > 0);
  const forest = forestShot(.22);
  assert.equal(forest.shutter, 1);
  assert.equal(forest.flash, 0);
  assert.ok(forest.reveal > .15);
});

test('the runner lands before the title and the camera settles before gameplay', () => {
  const impact = forestShot(landing);
  assert.equal(impact.fall, 1);
  assert.equal(impact.reveal, 1);
  assert.equal(impact.title, 0);
  assert.equal(impact.burst, 0);
  const end = forestShot(1);
  assert.equal(end.zoom, 1);
  assert.equal(end.hit, 0);
  assert.equal(end.title, 1);
  assert.equal(end.links, 1);
});

test('scrolling backwards restores the same forest frames and keeps CineForge until closed', () => {
  const frame = i => projectAt(forestStart + (runStart - forestStart) * i / 120);
  const shots = Array.from({length: 121}, (_, i) => forestShot(frame(i).forest));
  for (let i = 120; i >= 0; i--) {
    const stage = frame(i);
    const shot = forestShot(stage.forest);
    assert.deepEqual(shot, shots[i]);
    if (shot.shutter < 1) assert.ok(stage.inCinema);
    if (i > 0) {
      assert.ok(shot.shutter >= shots[i - 1].shutter);
      assert.ok(shot.reveal >= shots[i - 1].reveal);
      assert.ok(shot.zoom <= shots[i - 1].zoom);
    }
  }
});
