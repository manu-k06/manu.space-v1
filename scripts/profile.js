const tasks=[];
if(globalThis.PerformanceObserver?.supportedEntryTypes?.includes("longtask")) new PerformanceObserver(list=>{for(const e of list.getEntries()) tasks.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:"longtask",buffered:true});
const phoneKey = new URLSearchParams(location.search).get('phone');
const fullRoute = phoneKey && new URLSearchParams(location.search).has('full');
const sprites = new Set();
const decoded = selector => [...document.querySelectorAll(selector)].filter(img => img.complete && img.naturalWidth).length;
const outstanding = [];
const runId = Math.round(performance.timeOrigin);
function report(data) {
  const send = () => fetch('/__timing', {
    method: 'POST',
    headers: phoneKey ? {'x-test':phoneKey} : {},
    body: JSON.stringify(phoneKey ? {runId, ...data} : data)
  });
  if (!phoneKey) return send();
  const delivery = send().then(response => response.ok ? response : send(), send).then(response => response.ok, () => false);
  outstanding.push(delivery);
  return delivery;
}
const status = document.createElement('div');
if (phoneKey) {
  status.style.cssText = 'position:fixed;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:#000c;color:white;font:12px monospace;padding:8px;z-index:100000;white-space:nowrap;pointer-events:none';
  status.textContent = 'Starting phone test…';
  document.body.append(status);
  report({start:true,width:innerWidth,height:innerHeight,loadMs:Math.round(performance.now())});
  window.profileSprite = name => sprites.add(name);
  window.profileMap = progress => report({map:progress,ms:Math.round(performance.now()),y:Math.round(scrollY)});
  window.profileFallback = (busy, start) => report({fallback:true,busy,waitMs:Math.round(performance.now()-start)});
}
const frame=()=>new Promise(requestAnimationFrame);
while(!document.querySelector('.project-stage')) await frame();
if(matchMedia('(prefers-reduced-motion: reduce)').matches){
  status.textContent = 'Reduced motion is on. Animation test skipped.';
  await report({reducedMotion:true,done:true});
} else await run();

async function run(){
  const stage = document.querySelector('.project-stage');
  // Inspect inline animation values without forcing layout during a frame.
  const tracks = [
    ['lead', '.cf-lead', 'transform'],
    ['posters', '.cf-camera', 'transform'],
    ['preview', '.cf-preview', 'opacity'],
    ['runner', '.br-ranger i', 'transform'],
    ['gallery', '.pf-crop', 'transform'],
    ['withdraw', '.pf-gallery img', 'translate'],
    ['about', '.about-copy', '--bio'],
    ['contact', '.contact-frame', '--title']
  ].map(([name, selector, prop]) => [name, document.querySelector(selector)?.style, prop]);
  const anchor = document.getElementById('work');
  let routeStart;
  let renderer,buffer;
  const results=[];
  const scroll=y=>window.scrollTo({top:y,behavior:'instant'});
  const round=n=>Math.round(n*10)/10;
  const p95=a=>round(a.sort((x,y)=>x-y)[Math.floor(a.length*.95)]||0);
  let interrupted=false;
  document.onvisibilitychange=()=>{interrupted=true;report({visible:!document.hidden,phase:results.length})};
  async function phase(scene,duration,from,to,onFrame){
    const changes = {};
    const previous = {};
    const times=[],cpu=[],stalls=[],workerTimes=[];
    if (phoneKey) status.textContent = 'Testing · ' + scene;
    window.profileWorker = ms => workerTimes.push(ms);
    let draws=0,mosaics=0,earth=0;
    window.profileEarth=()=>earth++;
    window.profileMosaic=()=>mosaics++;
    window.profileFrame=ms=>cpu.push(ms);
    window.profileDraw=(type,w,h)=>{renderer=type;buffer=w+'x'+h;draws++};
    const startMs = await frame();
    let last=startMs,elapsed=0;
    interrupted=false;
    while(elapsed<duration){
      if (onFrame?.(elapsed) === false) break;
      if(from!=null) scroll(from+(to-from)*elapsed/duration);
      const now=await frame();
      const dt=now-last;
      last=now;
      if(interrupted || document.hidden){interrupted=false;continue}
      elapsed+=dt;
      times.push(dt);
      if (fullRoute && times.length % 6 === 1) {
        for (const [name, style, prop] of tracks) {
          const value = style?.getPropertyValue(prop);
          if (name in previous && previous[name] !== value) changes[name] = (changes[name] || 0) + 1;
          previous[name] = value;
        }
      }
      if(dt>25 && routeStart) stalls.push([round((scrollY-routeStart.y)/routeStart.height),round(dt)]);
    }
    const data={scene,startMs:round(startMs),endMs:round(last),stalls,tasks:tasks.splice(0,20),earth,width:innerWidth,height:innerHeight,mosaics,fps:round(times.length*1000/elapsed),p95:p95(times),max:round(Math.max(...times)),slowPct:round(100*times.filter(x=>x>25).length/times.length),js95:p95(cpu),jsMax:round(Math.max(0,...cpu)),drawHz:round(draws*1000/elapsed),renderer,buffer,y:scrollY};
    if (phoneKey) {
      if (fullRoute) data.changes = changes;
      data.assets = {
        posters: decoded('.cf-reel img'), feature: decoded('.cf-feature img.on'),
        title: decoded('.cf-title img'), sprites: [...sprites],
        tiles: decoded('.pf-gallery img'), hero: document.querySelectorAll('.pf-hero[data-ready]').length
      };
      data.worker95 = p95(workerTimes);
      data.workerMax = round(Math.max(0,...workerTimes));
      data.sky = document.querySelector('.stage.live-sky') ? 'live'
        : document.querySelector('.stage.software-sky') ? 'software' : 'waiting';
      data.liveEarth = !!document.querySelector('.earth.live');
      data.preview = !!document.querySelector('.sky-preview.ready');
    }
    results.push(data);
    report(data);
  }
  async function finishPhoneTest() {
    document.onvisibilitychange = null;
    status.textContent = 'Sending results…';
    const panel = document.createElement('pre');
    const ok = (await Promise.all(outstanding)).every(Boolean);
    const done = await report({done:true,ok,resized:stage.offsetHeight!==initialHeight});
    status.textContent = ok && done ? 'Results sent · You can close this tab' : 'Some results missing · Screenshot below';
    panel.style.cssText = 'position:fixed;inset:0;background:#060911;color:#e8efff;padding:12svh 4vw 4vh;font:12px/1.55 monospace;overflow:auto;z-index:99999';
    panel.textContent = 'Scene           FPS    Draw/s   Max ms\n' + results.map(r =>
      r.scene.padEnd(16)+String(r.fps).padEnd(7)+String(r.drawHz).padEnd(9)+r.max).join('\n');
    document.body.append(panel);
  }

  if (new URLSearchParams(location.search).has('opening')) {
    document.onvisibilitychange = null;
    await measureOpening();
    return;
  }
  await phase('startup',2000,0,0);
  if(document.getElementById('opening')) await phase('warmup',1500);
  if (phoneKey) {
    status.textContent = 'Preparing artwork…';
    while (document.getElementById('opening')) await frame();
  }
  report({opening:document.getElementById('opening')?.className ?? 'finished'});
  if (window.openingFrames?.length > 1) {
    const frames = window.openingFrames;
    const gaps = frames.slice(1).map((t,i) => t - frames[i]);
    const marks = performance.getEntriesByType('mark').filter(m => m.name.startsWith('opening:'));
    report({
      openingFps: round(1000 * gaps.length / (frames.at(-1) - frames[0])),
      first: round(frames[0]), last: round(frames.at(-1)),
      slow: gaps.filter(dt => dt > 25).length,
      worst: Math.max(...gaps),
      gaps: gaps.flatMap((dt,i) => dt > 25 ? [[round(frames[i]),round(dt)]] : []).slice(0,40),
      marks: marks.map(m => [m.name.slice(8),round(m.startTime)])
    });
  }
  await phase('idle',1500);
  // Browser windows may maximize during startup. Measure only once settled.
  const initialHeight = stage.offsetHeight;
  const work = anchor.getBoundingClientRect().top + scrollY;
  const unit = work / route.workStart;
  const vh = unit / (Number(getComputedStyle(stage).getPropertyValue('--route-scale')) || 1);
  const flight = work / route.flightEnd;
  const at = d => work + d * unit;
  const forest = at(route.forestStart), run = at(route.runStart);
  const pixels = at(route.galleryStart), gallery = at(route.galleryEnd);
  const mosaicEnd = pixels + .46 * (gallery - pixels);
  const orbitStart = at(route.orbitStart), india = at(route.india);
  const sunrise = orbitStart + .34 * (india - orbitStart);
  const globe = orbitStart + .85 * (india - orbitStart);
  const about = at(route.landing), locator = india + .62 * (about - india);
  const end = document.getElementById('contact').getBoundingClientRect().top + scrollY;
  report({screens: +(end / vh).toFixed(2), brave:await navigator.brave?.isBrave(),width:innerWidth,height:innerHeight,dpr:devicePixelRatio,vh,flight,work,visible:!document.hidden});
  routeStart = { y: work, height: unit };
  if (new URLSearchParams(location.search).has('home')) {
    // Exercise the direct shortcut and each project's different layer state.
    const visits = [null, work, run, gallery];
    for (const [index, position] of visits.entries()) {
      const pass = index + 1;
      if (position != null) {
        scroll(position);
        await phase('project ' + pass, 900);
      }
      scroll(end);
      await phase('contact ' + pass, 1250);
      document.querySelector('footer a[href="#home"]').click();
      await phase('home ' + pass, 3000, null, null, () => !!document.querySelector('.nav-veil'));
      await report({pass, y: scrollY, hash: location.hash, focus: document.activeElement.id});
      await phase('rest ' + pass, 600);
      await phase('depart ' + pass, 1000, 0, work * .36);
    }
    await phase('approach', 1500, work * .36, flight * (route.captureAt - .001));
    scroll(flight * (route.captureAt + .001));
    await phase('return to work', 1000 * route.descentSeconds + 600);
    await report({handoffError:round(scrollY - work)});
    scroll(gallery);
    await phase('return to gallery', 600);
    await report({galleryVisible: !document.querySelector('.pf').classList.contains('departed')});
    await report({done:true});
    return;
  }
  if (new URLSearchParams(location.search).has('navigation')) {
    const header = document.querySelector('.scene-nav');
    for (const id of ['work', 'bone-runner', 'pixelforge', 'about', 'contact', 'home']) {
      const target = document.getElementById(id);
      if (id === 'bone-runner' || id === 'pixelforge') {
        header.querySelector('.project-select button')?.click();
        await frame();
      }
      const link = header.querySelector(`a[href="#${id}"]`);
      if (!link || !link.getClientRects().length) {
        await report({shot:id, missing:true, done:true});
        return;
      }
      let previous = scrollY, reversals = 0, steps = 0;
      link.click();
      await phase(id, 4000, null, null, () => {
        const delta = scrollY - previous;
        if (delta) steps++;
        if (id === 'home' ? delta > 1 : delta < -1) reversals++;
        previous = scrollY;
        return location.hash !== '#' + id;
      });
      await new Promise(resolve => setTimeout(resolve, 450));
      await report({shot:id, header:header.dataset.scene, steps, reversals, hash:location.hash, error:round(target.getBoundingClientRect().top)});
    }
    await report({done:true});
    return;
  }
  if (new URLSearchParams(location.search).has('orbit')) {
    scroll(gallery);
    await phase('prepare Earth', 3000);
    for (let pass = 1; pass <= 2; pass++) {
      await phase('pullback ' + pass, 1500, gallery, sunrise);
      await phase('sunrise ' + pass, 1850, sunrise, globe);
      await phase('India ' + pass, 850, globe, india);
      await phase('Kerala ' + pass, 2350, india, locator);
      await phase('About pan ' + pass, 1800, locator, about);
      await phase('reverse ' + pass, 4800, about, gallery);
    }
    document.onvisibilitychange = null;
    await report({done:true, resized:stage.offsetHeight !== initialHeight});
    return;
  }
  const galleryTest = new URLSearchParams(location.search).has('gallery');
  const fromHero = fullRoute && new URLSearchParams(location.search).has('hero');
  async function measureGallery() {
    const includeHorizon = fullRoute && new URLSearchParams(location.search).has('horizon');
    const turn = includeHorizon ? globe : fullRoute ? sunrise : gallery;
    if (!fromHero) {
      scroll(forest);
      await phase('load', fullRoute ? 3000 : 1200);
    }
    await phase('forest', 1900, forest, run);
    await phase('run', 1650, run, pixels);
    for (let pass = 1; pass <= 3; pass++) {
      if (pass > 1) await phase('reverse ' + pass, includeHorizon ? 4050 : 2800, turn, pixels);
      await phase('pixels ' + pass, 1250, pixels, mosaicEnd);
      await phase('gallery ' + pass, 1550, mosaicEnd, gallery);
      if (fullRoute) await phase('pullback ' + pass, 1500, gallery, sunrise);
      if (includeHorizon) await phase('sunrise ' + pass, 1850, sunrise, globe);
    }
    if (fromHero) {
      await phase('reverse final', includeHorizon ? 4050 : 2800, turn, pixels);
      await phase('reverse run', 1650, pixels, run);
      await phase('reverse forest', 1900, run, forest);
    }
    document.onvisibilitychange = null;
    scroll(gallery);
    if (phoneKey) return finishPhoneTest();
    await report({done:true, resized:stage.offsetHeight !== initialHeight});
    return;
  }
  if (galleryTest && !fromHero) return measureGallery();
  if (new URLSearchParams(location.search).has('forest')) {
    // Enter through the real preview so decoding and first paint are included.
    scroll(work);
    await phase('work', 1200);
    await phase('cinema', 1700, work, forest);
    for (let pass = 1; pass <= 3; pass++) {
      if (pass > 1) await phase('reverse ' + pass, 1900, run, forest);
      await phase('forest ' + pass, 1900, forest, run);
    }
    document.onvisibilitychange = null;
    scroll(run);
    await report({done:true, resized:stage.offsetHeight !== initialHeight});
    return;
  }
  if (fullRoute) {
    await phase('stars', 2200, 0, .13*flight);
    await phase('clouds', 3500, .13*flight, .48*flight);
    await phase('approach', 1100, .48*flight, .55*flight);
  } else if (phoneKey) {
    // Compare the same cold and warm paths, including a pass without the
    // two volume integrations. No camera or particle changes in that pass.
    await phase('stars', 1500, 0, .13*flight);
    for (const scene of ['clouds', 'no clouds', 'clouds again']) {
      window.skipClouds = scene === 'no clouds';
      await phase(scene, 3200, .13*flight, .48*flight);
      if (scene !== 'clouds again') await phase('rewind', 1300, .48*flight, .13*flight);
    }
    await phase('approach', 900, .48*flight, .55*flight);
  } else {
    await phase('stars',2500,0,.32*flight);
    await phase('approach',2200,.32*flight,.55*flight);
  }
  await phase('disk',2300,.55*flight,(route.captureAt-.001)*flight);
  scroll((route.captureAt+.001)*flight);
  const captureMs = 2600;
  const handoffMs = route.descentSeconds * 1000 - captureMs + 100;
  await phase('capture',captureMs);
  await phase('handoff',handoffMs);
  report({handoffError:round(scrollY-work)});
  if (fullRoute && new URLSearchParams(location.search).has('films')) {
    const stop = at(1);
    await phase('preview', 1500, work, stop);
    const buttons = [...document.querySelectorAll('.cf-rail button')];
    // Exercise the actual selection handler, including the first paint
    // of each light field. Leave time for each crossfade to finish.
    const selections = [];
    await phase('lighting', 1000 * buttons.length, null, null, elapsed => {
      if (elapsed < 150 + 1000 * selections.length) return;
      const next = (selections.length + 1) % buttons.length;
      selections.push(round(performance.now()));
      buttons[next].click();
    });
    await report({selections, scenes:decoded('.cf-feature > img'), lights:document.querySelectorAll('.cf-room .on').length});
    const threshold = forest + .31 * (run - forest);
    await phase('exit', 1200, stop, threshold);
    await phase('landing', 1100, threshold, run);
    await phase('return to film', 1670, run, stop);
    return finishPhoneTest();
  }
  if (fullRoute && new URLSearchParams(location.search).has('flight')) {
    return finishPhoneTest();
  }
  await phase('cinema',1700,work,forest);
  if (galleryTest) return measureGallery();
  if (new URLSearchParams(location.search).has('cinema')) {
    // Reverse beyond the rearm point and let gravity drive every forward pass.
    for (let pass = 2; pass <= 3; pass++) {
      await phase('reverse ' + pass, 2500, forest, .65 * flight);
      await phase('approach ' + pass, 700, .65 * flight, route.captureAt * flight);
      scroll((route.captureAt + .001) * flight);
      await phase('capture ' + pass, captureMs);
      await phase('handoff ' + pass, handoffMs);
      report({handoffError:round(scrollY - work)});
      await phase('cinema ' + pass, 1700, work, forest);
    }
    document.onvisibilitychange = null;
    scroll(work);
    await report({done:true, resized:stage.offsetHeight !== initialHeight});
    return;
  }
  await phase('forest',1900,forest,run);
  await phase('run',1650,run,pixels);
  await phase('pixels',1250,pixels,mosaicEnd);
  await phase('gallery',1550,mosaicEnd,gallery);
  await phase('pullback',1500,gallery,sunrise);
  await phase('sunrise',1850,sunrise,globe);
  if (phoneKey) checkLanding('sunrise');
  await phase('India',850,globe,india);
  await phase('Kerala',2350,india,locator);
  await frame();

  function checkLanding(shot){
    const pos=document.querySelector('.geo-point').getBoundingClientRect();
    const opacity = selector => round(Number(getComputedStyle(document.querySelector(selector)).opacity));
    report({shot,title:opacity('.intro-heading'),first:opacity('.about-story p'),pin:[round(pos.x/innerWidth),round(pos.y/vh)],coords:getComputedStyle(document.querySelector('.geo-label span')).opacity,
      bio:getComputedStyle(document.querySelector('.about-story p:last-child')).opacity,
      anchor:round(document.getElementById('about').getBoundingClientRect().top),live:!!document.querySelector('.earth.live')});
  }
  checkLanding("locator");
  if (phoneKey) {
    const middle = locator + .48 * (about - locator);
    await phase('about entrance', 888, locator, middle);
    checkLanding('text entering');
    await phase('about', 962, middle, about);
  } else await phase("about",1850,locator,about);
  await frame();
  checkLanding("bio");
  const orbit=about+.65*(end-about);
  await phase("leave Kerala",2700,about,orbit);
  await phase("contact",1600,orbit,end);
  if (!phoneKey || fullRoute) {
    await phase("back to Kerala",3000,end,about);
    await phase("reverse descent",3000,about,india);
    await phase("reverse",3200,india,gallery);
    await phase("back to games",3800,gallery,run);
    await phase("back to cinema",3100,run,work);
    await phase("back to space",4200,work,0);
  }
  if (phoneKey) return finishPhoneTest();
  scroll(work);
  const summary=document.createElement('pre');
  summary.style='position:fixed;inset:0;z-index:999999;background:#090a0e;color:white;padding:5vw;overflow:auto;font:14px/1.65 monospace';
  summary.textContent='manudev.space   /   frame timings\n\nScene              FPS    p95 ms   >25 ms\n'+results.map(r=>r.scene.padEnd(19)+String(r.fps).padEnd(7)+String(r.p95).padEnd(9)+r.slowPct+'%').join('\n')+'\n\nTest complete. You can close this tab.';
  document.onvisibilitychange=null;
  document.body.append(summary);
  await report({done:true,width:innerWidth,height:innerHeight,resized:stage.offsetHeight!==initialHeight});
}

// Keep the cold-start timings separate from the visible entrance. Include the
// frame before the CSS animation starts so an expensive first paint is visible.
async function measureOpening() {
  const frames = [];
  let now = await frame();
  let end;
  const mark = name => performance.getEntriesByName('opening:' + name)[0]?.startTime;
  const timeout = now + 8000;
  do {
    frames.push(now);
    now = await frame();
    end = mark('end');
  } while (now < timeout && (!end || now < end + 1000));

  const start = mark('reveal');
  const round = value => Math.round(value * 10) / 10;
  const stats = (a, b) => {
    const times = frames.slice(1).flatMap((t, i) => t >= a && t < b ? [t - frames[i]] : []);
    if (!times.length) return null;
    times.sort((x,y) => x-y);
    return {
      fps: round(1000 * times.length / times.reduce((x,y) => x+y)),
      p95: round(times[Math.floor(times.length * .95)]),
      max: round(times.at(-1)),
      slow: times.filter(t => t > 25).length
    };
  };
  const hero = document.querySelector('.hero');
  await report({
    revealMs: round(start), endMs: round(end), visible: !document.hidden,
    loading: stats(0, start), reveal: stats(start, end), after: stats(end, now),
    live: !!document.querySelector('.stage.live-sky'),
    font: document.fonts.check('500 32px Inter'),
    brand: document.querySelector('.scene-nav .brand').textContent,
    overflow: hero.scrollWidth > hero.clientWidth, done: true
  });
}
