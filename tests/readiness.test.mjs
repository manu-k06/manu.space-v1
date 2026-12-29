import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadiness } from '../src/core/readiness.mjs';

test('desktop waits for both renderers, ignoring stale and duplicate messages', () => {
  const { report } = createReadiness(true);
  assert.equal(report('type').percent, 20);
  assert.equal(report('type').percent, 20);
  assert.equal(report('earth', .5).percent, 30);
  assert.equal(report('earth', .25).percent, 30);
  assert.equal(report('lens').ready, false);
  assert.equal(report('sky').ready, false);
  assert.equal(report('earth').ready, true);
});

test('mobile and data-saving connections can reveal without Earth', () => {
  const { report } = createReadiness(false);
  assert.equal(report('earth').percent, 0);
  report('sky');
  report('type');
  assert.equal(report('lens').ready, true);
});

test('a dropped frame restarts the stability check', () => {
  const { settled } = createReadiness(false);
  for (const time of [0, 16, 32, 48, 64, 98, 114, 130, 146, 162]) {
    assert.equal(settled(time), false);
  }
  assert.equal(settled(178), true);
});
