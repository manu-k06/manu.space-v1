import test from 'node:test';
import assert from 'node:assert/strict';
import { keralaZoom } from '../src/core/kerala.mjs';

test('late imagery eases into a held camera, missing imagery keeps the wide view', () => {
  assert.equal(keralaZoom(1.68, Infinity, 2500), 0);
  assert.equal(keralaZoom(1.68, 100, 100), 0);
  assert.equal(keralaZoom(1.68, 100, 800), 3.65 / 2);
  assert.equal(keralaZoom(1.68, 100, 1500), 3.65);
});

test('the local camera holds through About and rejoins the globe on departure', () => {
  const zoom = t => keralaZoom(t, 0, 2000);
  assert.equal(zoom(1.24), 0);
  for (const t of [1.68, 1.755, 2, 2.08]) assert.equal(zoom(t), 3.65);
  assert.equal(zoom(2.46), 0);
  for (let i=1; i<=100; i++) {
    assert.ok(zoom(1.24 + .0044*i) >= zoom(1.24 + .0044*(i-1)));
    assert.ok(zoom(2.08 + .0038*i) <= zoom(2.08 + .0038*(i-1)));
  }
});

test('desktop adapts to sustained misses without going below native CSS density', async () => {
  const { earthResolution, renderQuality } = await import('../src/core/quality.mjs');
  const res = earthResolution(renderQuality({ shortSide: 720 }));
  assert.equal(res.ratio(1200/720, 720, 1.25), 1.25);
  for (let i = 0; i < 20; i++) res.sample(33, true);
  assert.equal(res.ratio(1200/720, 720, 1.25), 1);
  assert.equal(res.ratio(1200/720, 720, 1), 1);
});

test('descent cruises through the cloud pass and brakes to a stop at the pin', () => {
  const zoom = t => keralaZoom(t, 0, 2000);
  const speed = t => (zoom(t + .001) - zoom(t - .001)) / .002;
  assert.ok(speed(1.24) < .002);
  assert.ok(speed(1.68) < .002);
  assert.ok(speed(1.31) < speed(1.40));
  assert.ok(speed(1.61) < speed(1.52));
  assert.ok(Math.abs(speed(1.40) - speed(1.52)) < 1e-8);
  assert.ok(Math.abs(zoom(1.46) - 3.65 / 2) < 1e-8);
});
