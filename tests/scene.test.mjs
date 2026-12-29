import assert from 'node:assert/strict';
import test from 'node:test';
import { sceneVariables } from '../src/core/styles.mjs';
import { decodeImages } from '../src/core/assets.js';

test('held styles skip writes and reverse scrolling restores earlier values', () => {
  const writes = [];
  const element = { style: { setProperty: (...args) => writes.push(args) } };
  const set = sceneVariables(element);
  for (const value of [0, 0, .25, .25, 1, 1, 0]) set('opacity', value);
  assert.deepEqual(writes, [0, .25, 1, 0].map(n => ['--opacity', n]));
});

test('failed image decoding does not block the queue, and unmount stops it', async () => {
  const controller = new AbortController();
  const order = [];
  const images = [
    { decode() { order.push(1); throw new Error('missing poster'); } },
    { decode() { order.push(2); controller.abort(); } },
    { decode() { order.push(3); } }
  ];
  await decodeImages(images, controller.signal);
  assert.deepEqual(order, [1, 2]);
});
