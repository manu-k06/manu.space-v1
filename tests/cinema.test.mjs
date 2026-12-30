import test from 'node:test';
import assert from 'node:assert/strict';
import { cinemaShot } from '../src/core/cinema.mjs';
import { blackout, descentSeconds, elapsedAt, firstLight, flightEnd, trajectory } from '../src/core/descent.mjs';

test('the projector stays dark until after the horizon has closed', () => {
  for (const flight of [blackout, (blackout + firstLight) / 2, firstLight]) {
    const shot = cinemaShot(flight, 0);
    for (const layer of ['light', 'lead', 'dust', 'posters', 'title', 'caption', 'details', 'preview']) {
      assert.equal(shot[layer], 0);
    }
  }
  const beam = cinemaShot(.953, 0);
  assert.ok(beam.light > 0 && beam.lead > 0 && beam.posters === 0);
  const posters = cinemaShot(.988, 0);
  assert.ok(posters.lead > 0 && posters.posters > 0 && posters.title === 0);
});

test('the crossing holds black briefly and clears the lead before the caption', () => {
  const hold = elapsedAt(firstLight, flightEnd) - elapsedAt(blackout, flightEnd);
  assert.ok(Math.abs(hold - .25) < .001);
  for (let i = 0; i <= descentSeconds * 120; i++) {
    const shot = cinemaShot(trajectory(i / 120, flightEnd), 0);
    if (shot.caption > 0) assert.equal(shot.lead, 0);
    if (shot.lead > .5) assert.equal(shot.title, 0);
  }
});

test('Work lands on the title and dissolves into the app before posters are released', () => {
  const work = cinemaShot(flightEnd, 0);
  assert.equal(work.depth, 0);
  assert.equal(work.lead, 0);
  assert.equal(work.drift, 0);
  assert.equal(work.scale, 1);
  assert.equal(work.title, 1);
  assert.equal(work.caption, 1);
  assert.equal(work.details, 1);
  assert.equal(work.light, 0);
  assert.equal(work.preview, 0);
  const app = cinemaShot(flightEnd, .415);
  assert.equal(app.posters, 0);
  assert.equal(app.title, 0);
  assert.ok(app.preview > .5);
  assert.equal(cinemaShot(flightEnd, 1).preview, 1);
});

test('the automatic descent moves the camera continuously and reversibly', () => {
  const shotAt = i => cinemaShot(trajectory(i / 60, flightEnd), 0);
  const frames = Array.from({length: descentSeconds * 60 + 1}, (_, i) => shotAt(i));
  for (let i = frames.length - 1; i > 0; i--) {
    const shot = shotAt(i);
    const previous = frames[i - 1];
    assert.deepEqual(shot, frames[i]);
    assert.ok(shot.depth >= previous.depth && shot.depth - previous.depth < 42);
    assert.ok(shot.leadZ >= previous.leadZ && shot.leadZ - previous.leadZ < 60);
    assert.ok(shot.leadX <= previous.leadX);
    assert.ok(shot.drift <= previous.drift);
    for (const layer of ['light', 'lead', 'dust', 'posters', 'title', 'caption', 'details']) {
      assert.ok(Math.abs(shot[layer] - previous[layer]) < .09);
    }
  }
});

test('the caption follows the wordmark and the app takes over before the dissolve ends', () => {
  const logo = cinemaShot(1.012, 0);
  assert.ok(logo.title > 0 && logo.caption === 0);
  const caption = cinemaShot(1.028, 0);
  assert.ok(caption.caption > 0 && caption.details === 0);
  const crossover = cinemaShot(flightEnd, .26);
  assert.equal(crossover.title, 0);
  assert.ok(crossover.preview > .25 && crossover.posters > .25);
});

test('phone priming preserves blackout and the visible shot through reverse travel', async () => {
  const { createCinemaMotion } = await import('../src/components/cinemaMotion.js');
  function scene(preload) {
    const layers = {};
    const screen = { style: {}, querySelector: key => layers[key] = { style: {} } };
    return { layers, draw: createCinemaMotion(screen, preload) };
  }
  const standard = scene(false);
  const phone = scene(true);
  for (const [flight, travel] of [[0,0], [blackout,0], [.98,0], [1.04,0],
    [flightEnd,0], [flightEnd,.2], [flightEnd,1], [.98,0], [0,0]]) {
    standard.draw(flight, travel, false);
    phone.draw(flight, travel, false);
    for (const [key, {style}] of Object.entries(phone.layers)) {
      const original = standard.layers[key].style;
      assert.equal(style.transform, original.transform);
      if (style.opacity == null) continue;
      if (flight <= blackout) assert.ok(style.opacity > 0 && style.opacity < .5 / 255);
      if (original.opacity >= .001 || flight === flightEnd) {
        assert.equal(style.opacity, original.opacity);
      }
    }
  }
});

test('the lead poster retraces its pass and stays hidden for reduced motion', async () => {
  const { createCinemaMotion } = await import('../src/components/cinemaMotion.js');
  const layers = {};
  const screen = { style: {}, querySelector: key => layers[key] = { style: {} } };
  const draw = createCinemaMotion(screen);
  const lead = layers['.cf-lead'].style;
  draw(.98, 0, false);
  assert.equal(lead.opacity, 1);
  const midway = lead.transform;
  draw(flightEnd, 0, false);
  assert.equal(lead.opacity, 0);
  draw(.98, 0, false);
  assert.equal(lead.transform, midway);
  draw(.98, 0, true);
  assert.equal(lead.opacity, 0);
  assert.equal(layers['.cf-title'].style.opacity, 1);
});

test('screen perspective settles independently of the ambient light and exit scale', async () => {
  const { createCinemaMotion } = await import('../src/components/cinemaMotion.js');
  const layers = {};
  const screen = { style: {}, querySelector: key => layers[key] = { style: {} } };
  const draw = createCinemaMotion(screen);
  const preview = layers['.cf-preview'].style;
  const projector = layers['.cf-projector'].style;
  preview.scale = .95;
  draw(flightEnd, .26, false);
  const entry = projector.transform;
  assert.match(entry, /perspective/);
  assert.equal(preview.transform, undefined);
  assert.ok(preview.opacity > 0 && preview.opacity < 1);
  draw(flightEnd, .6, false);
  assert.equal(preview.opacity, 1);
  assert.match(projector.transform, /rotateX\(0deg\) scale\(1\)/);
  draw(flightEnd, .26, false);
  assert.equal(projector.transform, entry);
  draw(flightEnd, 1, true);
  assert.equal(projector.transform, 'none');
  assert.equal(preview.scale, .95);
});
