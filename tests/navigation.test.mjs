import test from 'node:test';
import assert from 'node:assert/strict';
import { frameAt, landing, exitLength, workStart } from '../src/core/timeline.mjs';
import { flightEnd } from '../src/core/descent.mjs';
import { navigationShot, navigationEase, navigationScene, projectLinks } from '../src/core/navigation.mjs';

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

const layout = { unit: 600, travel: 4200 };

test('each cut stays within its destination and has a bounded duration', () => {
  const work = navigationShot('work', layout);
  const about = navigationShot('about', layout);
  const contact = navigationShot('contact', layout);
  const home = navigationShot('home', layout);
  for (const shot of [work, about, contact, home]) {
    assert.ok(shot.cover + shot.arrival <= 2100);
    assert.ok(shot.arrival > shot.cover);
  }
  assert.equal(work.distance, 0);
  assert.ok(about.distance > 3.4 * layout.unit && about.distance < 5 * layout.unit);
  assert.ok(contact.distance < 1.5 * layout.unit);
  assert.equal(home.distance, 0);
  assert.equal(navigationShot('unrelated', layout), undefined);
});

test('link entrances start inside the intended shot on both layouts', () => {
  for (const unit of [600, 900]) {
    const workY = workStart * unit;
    const geometry = { unit, workY, travel: workY / flightEnd, aspect: unit / 800,
      origin: 0, readSpace: 200, viewport: 900 };
    const start = (id, end) => frameAt(end - navigationShot(id, geometry).distance, geometry);
    const work = start('work', workY);
    assert.ok(Math.abs(work.flight - flightEnd) < 1e-6);
    const about = start('about', workY + landing * unit);
    assert.ok(about.camera.t > .6 && about.camera.t < 1);
    const contact = start('contact', workY + (landing + exitLength) * unit + geometry.readSpace);
    assert.ok(contact.camera.exit > .5 && contact.camera.exit < .69);
  }
});

test('navigation follows the settled hero, project, About and Contact shots', () => {
  const unit = 640;
  const workY = workStart * unit;
  const layout = { workY, unit, travel: workY / flightEnd, aspect: .52,
    viewport: 890, origin: 0, readSpace: 140 };
  const scene = y => navigationScene(frameAt(y, layout));
  assert.equal(scene(0), 'home');
  assert.equal(scene(workY * .5), null);
  for (const project of projectLinks) {
    assert.equal(scene(workY + project.distance * unit), project.id);
  }
  assert.equal(scene(workY + 2 * unit), null);
  assert.equal(scene(workY + 5 * unit), null);
  assert.equal(scene(workY + 10 * unit), null);
  assert.equal(scene(workY + landing * unit + 70), 'about');
  assert.equal(scene(workY + (landing + exitLength) * unit + layout.readSpace), 'contact');
});
