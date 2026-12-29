import { imageUrl, prepareImages } from '../core/sceneImages';
import { primedOpacity, sceneVariables } from '../core/styles.mjs';
import React from 'react';
import { forestShot, landing } from '../core/forest.mjs';
import { clamp, ease } from '../core/math.mjs';
import '../styles/genesis.css';

// Seeded trajectories allow a reverse scroll to reassemble the same flare.
function makeSparks() {
  let seed = 921;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return Array.from({length: 320}, (_, i) => {
    const lane = (i + random()) / 320 - .5;
    const depth = random();
    const drift = random() - .5;
    const delay = random();
    return {
      lane, depth, drift, delay,
      start: .137 + delay * .063 + Math.abs(lane) * .025,
      duration: .24 + depth * .13,
      lift: .035 + delay * .12,
      size: 1 + depth ** 3 * 3,
      color: depth > .72 ? '#fff8de' : depth > .36 ? '#c8ff86' : '#6cdb6c'
    };
  });
}

function scatter(ctx, w, h, t, sparks) {
  ctx.clearRect(0, 0, w, h);
  const impact = clamp((t - landing) / .18);
  for (let i = 0; i < sparks.length; i += w < 600 ? 2 : 1) {
    const {lane, depth, drift, delay, start, duration, lift, size, color} = sparks[i];
    let x, y, alpha;
    if (t < landing) {
      if (t <= start) continue;
      const u = clamp((t - start) / duration);
      const spread = 1 - (1 - u) ** 3;
      const floor = .248 + (depth - .5) * .048;
      x = .5 + lane * (.23 + .45 * spread) + drift * .12 * u;
      y = .5 + floor * u * u - lift * u * (1 - u) * 2;
      alpha = ease(u, 0, .06) * (1 - ease(t, .47 + depth * .08, landing));
    } else {
      const u = clamp(impact * 1.45 - delay * .4);
      x = .5 + lane * (.06 + u * .64);
      y = .75 - 4 * u * (1 - u) * (.015 + .135 * depth ** 3) + .03 * u * drift;
      alpha = (1 - u) * ease(u, 0, .08);
    }
    if (alpha <= 0) continue;
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha * (.4 + depth * .6);
    ctx.fillRect(x * w, y * h, size, size);
  }
  ctx.globalAlpha = 1;
}

// Center each jump on the instant the two characters cross paths.
const encounters = [.29,.7];
function jumpPhase(run) {
  const center = run<.5 ? encounters[0] : encounters[1];
  return clamp(.5+(run-center)/.31);
}
function runFrame(run) {
  const phase = jumpPhase(run);
  if (phase>0 && phase<1) return Math.floor(phase*12);
  return 12 + Math.floor(run*96)%12;
}

// Move a clipped sheet on the compositor instead of repainting each sprite.
function poseSheet(actor,col,row,rows) {
  actor.firstElementChild.style.transform='translate3d('+(-100*col/6)+'%,'+(-100*row/rows)+'%,0)';
}

function paintRun(set,foes,run) {
  const phase = jumpPhase(run);
  const jump = 4*phase*(1-phase);
  const tracking = ease(run,0,.14)*(1-ease(run,.84,1));
  const x = -.17*tracking;
  set('tracking',tracking);
  set('jump',jump);
  set('runnerX',x*100+'vw');
  set('pan',-run*26+'%');
  set('push',ease(run,0,.84)*.34);
  foes.forEach((foe,i)=>{
    const offset = (encounters[i]-run)*3.65;
    // Park the clipped sheet beyond the viewport instead of recreating
    // its layer on the first backward step from PixelForge.
    const position = Math.max(-1, Math.min(1, x + offset));
    foe.style.transform = 'translate3d(' + position*100 + 'vw,0,0) scaleX(-1)';
    if (Math.abs(position) < 1) poseSheet(foe,Math.floor(run*48)%6,i,2);
  });
}

export function createTransition(world, cinema) {
  const set = sceneVariables(world);
  const canvas = world.querySelector('canvas');
  const ranger = world.querySelector('.br-ranger');
  const preview = cinema.querySelector('.cf-preview');
  let previousShutter;
  function closeCinema(shutter) {
    if (shutter === previousShutter) return;
    previousShutter = shutter;
    cinema.style.clipPath = shutter ? `inset(${shutter * 50}% 0)` : '';
    preview.style.scale = shutter ? 1 - .14 * shutter : '';
    cinema.style.opacity = shutter ? 1 - shutter : '';
    cinema.style.visibility = shutter === 1 ? 'hidden' : '';
    cinema.inert = shutter > .3;
  }

  function pose(frame) {
    poseSheet(ranger,frame%6,Math.floor(frame/6),4);
  }
  const sparks = makeSparks();
  const foes = world.querySelectorAll('.br-foe');
  let last, lastRun, width, height, staticMode, mounted, requested = false;
  return ({ cinema: travel, forest, run, loadForest }, reduced, w, h) => {
    const t = reduced ? 1 : forest;
    if (loadForest && !requested) {
      requested = true;
      prepareImages('genesis').then(() => {
        if (!world.isConnected) return;
        document.fonts.load('1em MedievalSharp').catch(()=>{});
        // Keep image URLs off the animated ancestor. Inherited custom
        // properties forced the browser to repaint the sheets on every pan.
        const artwork = {
          forest: [world.querySelector('.br-forest')],
          ranger: [ranger.firstElementChild],
          foes: world.querySelectorAll('.br-foe i')
        };
        for (const [name, layers] of Object.entries(artwork)) {
          const image = new Image();
          image.src = imageUrl('/genesis/' + name + '.webp');
          for (const layer of layers) layer.style.backgroundImage = `url("${image.src}")`;
          image.decode().then(() => {
            if (import.meta.env.MODE === 'profile') window.profileSprite?.(name);
          }).catch(() => {});
        }
        world.classList.add('loaded');
      });
    }
    // Give the forest, mist and spark canvas time to rasterize before the
    // shutter closes. Their timing stays tied to the same scroll position.
    const show = reduced || travel > .8;
    const changed = w!==width || h!==height;
    if (show===mounted && t===last && run===lastRun && !changed && staticMode===reduced) return;
    const justRunning=t===1 && last===1 && !changed && staticMode===reduced;
    // One scroll timeline drives the camera and both encounters. No game loop.
    if (run!==lastRun || changed) {
      paintRun(set,foes,run);
      lastRun=run;
    }
    if (justRunning) {
      pose(runFrame(run));
      return;
    }
    const justSwitchedMode = staticMode !== reduced;
    staticMode=reduced;
    last=t; width=w; height=h;
    const shot = forestShot(t);
    closeCinema(reduced ? 0 : shot.shutter);
    if (show !== mounted || justSwitchedMode) {
      mounted = show;
      world.parentElement.style.backgroundColor = show && !reduced ? '#000' : '';
      world.style.visibility = show ? 'visible' : 'hidden';
    }
    if (!show) return;

    set('light', shot.flash);
    set('beam', shot.span);
    set('forest', primedOpacity(shot.reveal, !reduced));
    set('zoom', shot.zoom);
    set('drift', shot.mist);
    set('pool', shot.pool);
    set('arrival', primedOpacity(shot.arrival, t > .3));
    set('drop', (-.62 * (1 - shot.fall ** 2) * h) + 'px');
    set('hit', shot.hit);
    set('burst', shot.burst);
    // Prepare the title separately from the sprite sheet and impact.
    set('title', primedOpacity(shot.title, t > .21));
    set('links', shot.links);
    pose(shot.fall === 1 ? runFrame(run) : Math.floor(shot.fall * 12));
    const drawing = t < .85;
    canvas.hidden = !drawing;
    if (!drawing) return;
    // A single resolution-capped layer, only active while scrolling.
    const scale = Math.min(1,960/w,(w < 600 ? 540 : 720)/h);
    const cw = Math.round(w*scale), ch = Math.round(h*.5*scale);
    if (canvas.width!==cw || canvas.height!==ch) {
      canvas.width=cw; canvas.height=ch;
    }
    const ctx=canvas.getContext('2d');
    ctx.setTransform(cw/w,0,0,ch*2/h,0,-ch*.8);
    if (t > .137) scatter(ctx,w,h,t,sparks);
    else ctx.clearRect(0,0,w,h);
  };
}

export function Genesis({world,project}) {
  return <section ref={world} className="genesis" aria-label="Bone Runner">
    <div className="br-forest" aria-hidden="true"/>
    <div className="br-mist" aria-hidden="true"/>
    <div className="br-slit" aria-hidden="true"/>
    <div className="br-pool" aria-hidden="true"/>
    <div className="br-shadow" aria-hidden="true"/>
    <div className="br-foe" aria-hidden="true"><i/></div>
    <div className="br-foe" aria-hidden="true"><i/></div>
    <div className="br-ranger" aria-hidden="true"><i/></div>
    <canvas hidden aria-hidden="true"/>
    <div className="br-title">
      <span>· Genesis ·</span>
      <h2>Bone Runner</h2>
    </div>
    <div className="cf-meta mono"><span>02 / Selected work</span><span>{project.meta}</span></div>
    <div className="cf-foot">
      <span className="mono">JavaScript · Canvas · Supabase</span>
      <div>
        <a href={project.link} target="_blank" rel="noreferrer">Play game</a>
        <a href={'https://github.com/'+project.repo} target="_blank" rel="noreferrer">GitHub</a>
      </div>
    </div>
  </section>;
}
