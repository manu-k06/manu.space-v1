import test from 'node:test';
import assert from 'node:assert/strict';
import { filmEnd, forestShot, landing } from '../src/core/forest.mjs';
import { forestStart, projectAt, runStart } from '../src/core/timeline.mjs';

test('the ranger stays hidden until CineForge has left in both directions', () => {
  for (let i = 0; i <= 100; i++) {
    const shot = forestShot(filmEnd * i / 100);
    assert.equal(shot.arrival, 0);
    assert.equal(shot.fall, 0);
  }
  assert.equal(forestShot(filmEnd).lift, 1);
  assert.equal(forestShot(landing).fall, 1);
  assert.equal(forestShot(landing).arrival, 1);
});

test('the forest rises through the mist while CineForge is still leaving', () => {
  assert.equal(forestShot(0).lift, 0);
  const overlap = forestShot(.36);
  assert.ok(overlap.lift < 1 && overlap.reveal > 0);
  assert.equal(overlap.haze, 1);
  assert.equal(forestShot(1).haze, 0);
});

test('the runner lands before the title and the camera settles before gameplay', () => {
  const impact = forestShot(landing);
  assert.equal(impact.reveal, 1);
  assert.equal(impact.title, 0);
  assert.equal(impact.burst, 0);
  const end = forestShot(1);
  assert.equal(end.zoom, 1);
  assert.equal(end.hit, 0);
  assert.equal(end.title, 1);
  assert.equal(end.links, 1);
});

test('scrolling backwards restores the same forest frames and keeps CineForge until covered', () => {
  const frame = i => projectAt(forestStart + (runStart - forestStart) * i / 120);
  const shots = Array.from({length: 121}, (_, i) => forestShot(frame(i).forest));
  for (let i = 120; i >= 0; i--) {
    const stage = frame(i);
    const shot = forestShot(stage.forest);
    assert.deepEqual(shot, shots[i]);
    if (shot.lift < 1) assert.ok(stage.inCinema);
    if (i > 0) {
      assert.ok(shot.lift >= shots[i - 1].lift);
      assert.ok(shot.reveal >= shots[i - 1].reveal);
      assert.ok(shot.zoom <= shots[i - 1].zoom);
    }
  }
});
