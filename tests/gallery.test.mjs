import test from 'node:test';
import assert from 'node:assert/strict';
import { featureFrame, galleryLayout, galleryShot, rowFrame, prepareRow, tileFrame, tilePath } from '../src/core/gallery.mjs';

import { primedOpacity } from '../src/core/styles.mjs';
import { galleryFadeEnd } from '../src/core/timeline.mjs';

test('the worker-free crossfade keeps the forest or castle visible through the wave', () => {
  for (let i = 0; i <= 100; i++) {
    const shot = galleryShot(i / 100);
    const coverage = shot.castle + (1 - shot.castle) * shot.forest;
    assert.ok(coverage > .84);
  }
  assert.equal(galleryShot(0).mosaic, 0);
  assert.equal(galleryShot(.22).mosaic, 1);
  assert.equal(galleryShot(.47).mosaic, 0);
  assert.equal(galleryShot(1).details, 1);
});

test('the castle fills every crop without stretching or retaining the portrait zoom', () => {
  for (const [w,h] of [[390,844],[1280,720],[1608,824],[2560,900]]) {
    const layout = galleryLayout(w, h);
    for (let i = 0; i <= 100; i++) {
      const {x,y,imageX,imageY} = featureFrame(layout, i / 100);
      const scale = Math.max(w * x / layout.imageWidth, h * y / layout.imageHeight);
      assert.ok(Math.abs(x * imageX - scale) < 1e-9);
      assert.ok(Math.abs(y * imageY - scale) < 1e-9);
    }
    assert.equal(featureFrame(layout, 1).offset, -layout.step);
  }
});

test('the rows settle before the Earth departure and reverse to the same frames', () => {
  for (let row = 0; row < 5; row++) {
    const middle = rowFrame(.65, row);
    const end = rowFrame(1, row);
    assert.equal(end.opacity, 1);
    assert.equal(end.scale, 1);
    assert.ok(Math.abs(end.offset) + Math.abs(end.roll) === 0);
    assert.deepEqual(rowFrame(.65, row), middle);
    assert.equal(rowFrame(.45, row).opacity, 0);
  }
});

test('gallery prepares each row separately before it becomes visible', () => {
  const starts = new Set();
  for (let row = 0; row < 5; row++) {
    let t = 0;
    while (t < 1 && !prepareRow(t, row)) t += .001;
    assert.equal(rowFrame(t, row).opacity, 0);
    starts.add(t);
    assert.equal(prepareRow(1, row), true);
  }
  assert.equal(starts.size, 5);
});

test('all wallpapers shrink into their glints and return to the original pose', () => {
  for (let i = 0; i < 24; i++) {
    const path = tilePath(i, 1, -1);
    const start = tileFrame(path, 0, 0);
    const end = tileFrame(path, galleryFadeEnd, 1);
    assert.equal(start.scale, 1);
    assert.equal(start.opacity, 1);
    assert.equal(start.glint, 0);
    assert.equal(end.phase, 1);
    assert.equal(end.opacity, 0);
    assert.ok(end.glint > 0);
    assert.equal(tileFrame(path, .4, 1).glint, 0);
    assert.deepEqual(tileFrame(path, 0, 0), start);
  }
});

test('the gallery text clears before the backdrop and returns on reverse scroll', () => {
  const start = galleryShot(1);
  const mid = galleryShot(1, .079);
  assert.equal(mid.heading, 0);
  assert.equal(mid.details, 0);
  assert.ok(mid.backdrop > 0 && mid.backdrop < 1);
  assert.equal(galleryShot(1, .21).backdrop, 0);
  assert.deepEqual(galleryShot(1, 0), start);
});

test('the castle covers the frozen forest until the reverse mosaic starts', () => {
  for (let i = 100; i >= 36; i--) {
    const shot = galleryShot(i / 100);
    assert.equal(shot.forest, 0);
    assert.equal(shot.ui, 0);
    assert.equal(shot.castle, 1);
  }
  assert.ok(galleryShot(.34).forest > 0);
  assert.equal(galleryShot(0).ui, 1);
});

test('priming text stays below half a color step and preserves the visible fade', () => {
  assert.equal(primedOpacity(0, false), 0);
  assert.ok(primedOpacity(0, true) > 0 && primedOpacity(0, true) < .5 / 255);
  for (const opacity of [.01, .5, 1]) assert.equal(primedOpacity(opacity, true), opacity);
});
