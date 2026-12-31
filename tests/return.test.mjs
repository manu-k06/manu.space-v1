import test from 'node:test';
import assert from 'node:assert/strict';
import {returnPath,india,landing,orbitStart,departurePath,exitLength,galleryEnd,projectAt} from '../src/core/timeline.mjs';

test('the orbit meets the descent at India with a reversible camera',()=>{
  assert.equal(returnPath(orbitStart,false).t,0);
  assert.equal(returnPath(india,false).t,1);
  const samples=Array.from({length:201},(_,i)=>orbitStart+(landing-orbitStart)*i/200);
  const forward=samples.map(d=>returnPath(d,false));
  assert.deepEqual(samples.reverse().map(d=>returnPath(d,false)),forward.slice().reverse());
  for(let i=1;i<forward.length;i++) assert.ok(forward[i].t>=forward[i-1].t);
});
test('the locator centers first, then moves clear of the introduction',()=>{
  for(const portrait of [false,true]){
    const center=returnPath(india+.62*(landing-india),portrait);
    assert.ok(center.descent >= .69 && center.descent < .735);
    assert.equal(center.pan,0);
    const end=returnPath(landing,portrait);
    assert.equal(end.t,2);
    assert.equal(end.x,portrait?0:.235);
    assert.equal(end.y,portrait?-.315:0);
    assert.deepEqual(returnPath(landing+1,portrait),end);
  }
});

test('the pullback starts at Kerala and ends centered above Contact',()=>{
  for(const portrait of [false,true]){
    const start=departurePath(landing,portrait);
    assert.deepEqual(start,{...returnPath(landing,portrait),exit:0});
    const end=departurePath(landing+exitLength,portrait);
    assert.equal(end.t,3);
    assert.equal(end.x,0);
    assert.ok(end.y<-.25 && end.y>-.31);
    assert.deepEqual(departurePath(landing+exitLength+1,portrait),end);
    for(let i=0;i<100;i++){
      const d=landing+exitLength*i/100;
      const a=departurePath(d,portrait);
      const b=departurePath(d+exitLength/100,portrait);
      assert.ok(a.t<b.t && Math.hypot(a.x-b.x,a.y-b.y)<.02);
    }
  }
});

test('the gallery holds still while Earth prepares its first frame', () => {
  assert.ok(galleryEnd < orbitStart);
  for (const distance of [galleryEnd, (galleryEnd + orbitStart) / 2, orbitStart]) {
    assert.equal(projectAt(distance).gallery, 1);
    assert.equal(returnPath(distance, true).t, 0);
  }
});

test('portrait pullback starts gently and reaches India without extra scrolling', () => {
  const orbit = (t, portrait) => returnPath(orbitStart + (india - orbitStart) * t, portrait).t;
  assert.ok(orbit(.12, true) < orbit(.12, false));
  assert.equal(orbit(1, true), 1);
  assert.ok(Math.abs(orbit(.999, true) - orbit(.999, false)) < 1e-6);
  for (let i = 1; i <= 500; i++) {
    const delta = orbit(i / 500, true) - orbit((i - 1) / 500, true);
    assert.ok(delta > 0 && delta < .0023);
  }
});
