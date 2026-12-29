import test from 'node:test';
import assert from 'node:assert/strict';
import { createDescent, flightEnd } from '../src/core/descent.mjs';
import { frameAt, landing, remapScroll, workStart } from '../src/core/timeline.mjs';
import { renderQuality, flightAssets, flightResolution } from '../src/core/quality.mjs';

function layout(unit, viewport, readSpace) {
  const workY = workStart * unit;
  return { unit, viewport, origin:0, workY, readSpace, travel:workY / flightEnd, aspect:.46 };
}

test('toolbar overscan does not move project anchors', () => {
  const small = layout(760,760,0);
  const full = layout(760,844,0);
  for (const y of [0,3500,5700,9120,16188]) {
    const a = frameAt(y,small);
    const b = frameAt(y,full);
    assert.equal(a.distance,b.distance);
    assert.equal(a.flight,b.flight);
    assert.deepEqual(a.camera,b.camera);
  }
});

test('rotation preserves flight, projects, reading progress and exit', () => {
  const a = layout(760,844,200);
  const b = layout(355,390,500);
  const reading = a.workY + landing * a.unit;
  for (const y of [0,4096,9200,reading,reading+100,reading+200,reading+200+760]) {
    const next = remapScroll(y,a,b);
    assert.ok(Math.abs(remapScroll(next,b,a) - y) < .001);
    assert.ok(Math.abs(frameAt(y,a).distance - frameAt(next,b).distance) < .001);
  }
});

test('gravity waits for touch and resumes from the actual release point', () => {
  const advance = createDescent();
  advance(.62,0,flightEnd);
  assert.equal(advance(.81,500,flightEnd,true),undefined);
  assert.equal(advance(.84,5000,flightEnd,true),undefined);
  assert.ok(Math.abs(advance(.84,5100,flightEnd)-.84)<.001);
  assert.ok(advance(.84,5400,flightEnd)>.84);
  assert.equal(advance(.83,5500,flightEnd,true),undefined);
  assert.ok(Math.abs(advance(.83,7000,flightEnd)-.83)<.001);
  advance(flightEnd,15000,flightEnd);
  advance(.95,16000,flightEnd,true);
  assert.equal(advance(.95,17000,flightEnd),undefined);
});

test('standard phones share desktop flight detail without changing Earth or scene packs', () => {
  const desktop = renderQuality({shortSide:900});
  const mobile = renderQuality({shortSide:390, memory:8});
  for (const key of ['flight','particles','texture']) assert.equal(mobile[key], desktop[key]);
  assert.equal(mobile.compact, true);
  assert.equal(desktop.compact, false);
  assert.equal(mobile.earth, 1120000);
  assert.deepEqual(flightAssets(mobile), {sky:'/deep-space.jpg', plasma:'/plasma.jpg'});
  for (const constraints of [{memory:4}, {saveData:true}]) {
    const low = renderQuality({shortSide:820,coarse:true,...constraints});
    assert.equal(flightAssets(low).plasma, '/plasma-mobile.jpg');
    assert.ok(low.flight < mobile.flight);
  }
});

test('flight resolution ignores isolated stalls, respects the floor and recovers', () => {
  const quality = renderQuality({shortSide:390});
  const resolution = flightResolution(quality);
  const frames = (n, ms, moving=true) => {
    for (let i=0; i<n; i++) resolution.sample(ms, moving);
  };
  frames(30,16);
  frames(1,100);
  frames(60,33,false);
  assert.equal(resolution.pixels,quality.flight);
  frames(180,33);
  assert.equal(resolution.pixels,quality.floor);
  frames(110,16);
  frames(1,1000);
  frames(110,16);
  assert.equal(resolution.pixels,quality.floor);
  frames(600,16);
  assert.equal(resolution.pixels,quality.flight);
});

test('the forest and gallery load ahead of their transition frames', async () => {
  const {projectAt, forestStart} = await import('../src/core/timeline.mjs');
  assert.equal(projectAt(-2).loadForest, false);
  assert.equal(projectAt(-.8).loadForest, true);
  assert.equal(projectAt(0).loadGallery, false);
  assert.equal(projectAt(forestStart - .5).loadGallery, true);
});

test('every packed scene can be sliced back into the original images', async () => {
  const { packImages } = await import('../scripts/scenePacks.mjs');
  const { readFileSync } = await import('node:fs');
  for (const scene of ['cineforge', 'genesis', 'pixelforge', 'earth']) {
    const root = scene === 'earth' ? 'src/assets' : 'public';
    const { entries, source } = packImages(root + '/' + scene, scene);
    assert.ok(entries.length);
    if (scene === 'earth') {
      assert.equal(entries.filter(([path]) => path === '/deep-space.jpg').length, 0);
      assert.ok(!entries.some(([path]) => path.includes('stars.webp')));
    }
    let start = 0;
    for (const [path, end] of entries) {
      assert.ok(end > start);
      assert.ok(source.subarray(start, end).equals(readFileSync(root + path)), path);
      start = end;
    }
    assert.equal(start, source.length);
  }
});

test('mobile readiness includes all four artwork transfers', async () => {
  const { createReadiness } = await import('../src/core/readiness.mjs');
  const gate = createReadiness(false, true);
  for (const step of ['type', 'lens', 'sky']) gate.report(step);
  assert.equal(gate.report('artwork', .75).ready, false);
  assert.equal(gate.report('artwork', 1).ready, true);
});

test('Earth preserves detail through idle holds and limits repeated slow draws', async () => {
  const { earthResolution } = await import('../src/core/quality.mjs');
  const phone = earthResolution(renderQuality({shortSide:390, memory:8}));
  const pixels = () => Math.round(390 * 844 * phone.ratio(390 / 844, 844, 3) ** 2);
  assert.equal(pixels(), 1120000);
  for (let i=0; i<60; i++) {
    assert.equal(phone.sample(50, false), false);
    assert.equal(phone.sample(16.7, true), false);
  }
  assert.equal(pixels(), 1120000);
  for (let i=0; i<60; i++) phone.sample(33, true);
  assert.equal(pixels(), 716800);
  assert.equal(phone.ratio(.5, 400, 1), 1);
});
