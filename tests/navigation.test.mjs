import test from 'node:test';
import assert from 'node:assert/strict';
import { navigationDuration, navigationEase } from '../src/core/navigation.mjs';

test('navigation slows at both ends and never reverses or overshoots', () => {
  assert.equal(navigationEase(0), 0);
  assert.equal(navigationEase(1), 1);
  assert.ok(navigationEase(.01) < .001);
  for (let i = 1; i <= 1000; i++) {
    const t = i / 1000;
    assert.ok(navigationEase(t) >= navigationEase((i - 1) / 1000));
    assert.ok(Math.abs(navigationEase(t) + navigationEase(1 - t) - 1) < 1e-12);
  }
});

test('longer trips get more time, with the same limit in both directions', () => {
  assert.ok(navigationDuration(7.5) > navigationDuration(1));
  assert.ok(navigationDuration(23) > navigationDuration(7.5));
  assert.equal(navigationDuration(-23), navigationDuration(23));
  assert.equal(navigationDuration(100), 6.5);
});
