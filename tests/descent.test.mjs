import test from 'node:test';
import assert from 'node:assert/strict';
import { flightEnd as landing, createDescent, descentSeconds, captureAt, blackout, firstLight, elapsedAt, trajectory } from '../src/core/descent.mjs';

test('a forward crossing reaches Cineforge without further input',()=>{
  for (const hz of [24,60,120]) {
    let prev=captureAt;
    for (let i=1;i<=descentSeconds*hz;i++) {
      const current=trajectory(i/hz,landing);
      assert.ok(current>=prev && current<=landing);
      prev=current;
    }
    assert.equal(prev,landing);
  }
});
test('a swipe can join the pull at any point without rewinding the scene',()=>{
  for(const start of [captureAt,.84,blackout,firstLight,1,1.06]) {
    const elapsed=elapsedAt(start,landing);
    assert.ok(Math.abs(trajectory(elapsed,landing)-start)<.00005);
    assert.ok(trajectory(elapsed+1/120,landing)>start);
  }
});

test('gravity carries a stopped scroll to Work at different refresh rates', () => {
  for (const hz of [30, 60, 90, 120, 144]) {
    const advance = createDescent();
    assert.equal(advance(.77, 0, landing), undefined);
    let position = captureAt;
    for (let i = 1; i <= descentSeconds * hz; i++) {
      const next = advance(position, i * 1000 / hz, landing);
      if (next == null) break;
      assert.ok(next >= position && next <= landing);
      position = next;
    }
    assert.ok(Math.abs(landing - position) <= .00015);
  }
});

test('a reverse pass stays free until the user retreats and crosses again', () => {
  const advance = createDescent();
  for (const position of [landing, .98, .84, .75, .85, .65, .76]) {
    assert.equal(advance(position, 0, landing), undefined);
  }
  assert.ok(advance(.8, 20, landing) >= .8);
  assert.ok(advance(.94, 50, landing) >= .94);
  assert.ok(advance(.94, 100, landing) > .94);
});
