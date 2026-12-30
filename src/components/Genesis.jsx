import { imageUrl, prepareImages, warmProjects } from '../core/sceneImages';
import { primedOpacity, sceneVariables } from '../core/styles.mjs';
import React from 'react';
import { controlsEnd, forestShot, landing } from '../core/forest.mjs';
import { clamp, ease } from '../core/math.mjs';
import '../styles/genesis.css';

// Draw only the short landing plume. Trajectories retrace on reverse scroll.
function landingDust(ctx, w, h, t) {
  const impact = clamp((t - landing) / .18);
  ctx.fillStyle = '#ffdcaa';
  let seed = 921;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) {
    const depth = random();
    const lane = random() - .5;
    const u = clamp(impact * 1.4 - random() * .4);
    const x = .5 + lane * (.06 + u * .64);
    const y = .75 - 4 * u * (1 - u) * (.015 + .13 * depth ** 3);
    const size = 1 + depth ** 3 * 3;
    ctx.globalAlpha = (1 - u) * ease(u, 0, .08) * (.35 + depth * .65);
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
  const canvas = world.querySelector('.br-dust');
  const ranger = world.querySelector('.br-ranger');
  const theatre = cinema.querySelector('.cf-theatre');
  let dustReady = false;
  function pose(frame) {
    poseSheet(ranger,frame%6,Math.floor(frame/6),4);
  }
  const foes = world.querySelectorAll('.br-foe');
  let last, lastRun, width, height, staticMode, mounted, requested = false;
  return ({ showForest: show, forest, run, loadForest }, reduced, w, h) => {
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
    const lift = reduced ? 0 : shot.lift;
    theatre.style.transform = lift ? `translate3d(0,${-h * .62 * lift}px,0) scale(${1 - .24 * lift})` : '';
    // Keep the screen cached for the reverse lift. A zero opacity
    // releases its poster and ambient light layers together.
    theatre.style.opacity = lift ? primedOpacity(1 - lift, warmProjects) : '';
    const inactive = !reduced && t >= controlsEnd;
    if (cinema.inert !== inactive) cinema.inert = inactive;
    if (show !== mounted || justSwitchedMode) {
      mounted = show;
      world.parentElement.style.backgroundColor = show && !reduced ? '#000' : '';
      world.style.visibility = show || warmProjects ? 'visible' : 'hidden';
    }
    if (!show && !warmProjects) return;

    set('forest', primedOpacity(shot.reveal, !reduced));
    set('haze', shot.haze);
    set('descent', (1 - shot.mist) * 52 + '%');
    set('zoom', shot.zoom);
    set('drift', shot.mist);
    set('pool', shot.pool);
    set('arrival', primedOpacity(shot.arrival, !reduced && warmProjects));
    ranger.style.transform = shot.fall < 1
      ? `translateY(${-.61 * h * (1 - shot.fall ** 2)}px)`
      : '';
    set('hit', shot.hit);
    set('burst', shot.burst);
    // Keep text layers ready through the jump and the reverse pass.
    set('title', primedOpacity(shot.title, !reduced));
    set('links', primedOpacity(shot.links, !reduced));
    pose(shot.fall < 1 ? Math.floor(shot.fall * 12) : runFrame(run));
    const drawing = t >= landing && t < .85;
    canvas.style.opacity = primedOpacity(drawing ? 1 : 0, !reduced);
    if (!drawing && !changed && dustReady) return;
    // A single resolution-capped layer, only active while scrolling.
    const scale = Math.min(1,960/w,(w < 600 ? 540 : 720)/h);
    const cw = Math.round(w*scale), ch = Math.round(h*.5*scale);
    if (canvas.width!==cw || canvas.height!==ch) {
      canvas.width=cw; canvas.height=ch;
    }
    dustReady = true;
    const ctx=canvas.getContext('2d');
    ctx.setTransform(cw/w,0,0,ch*2/h,0,-ch*.8);
    ctx.clearRect(0,0,w,h);
    if (drawing) landingDust(ctx,w,h,t);
  };
}

export function Genesis({world,project}) {
  return <section ref={world} className="genesis" aria-label="Bone Runner">
    <div className="br-forest" aria-hidden="true"/>
    <div className="br-mist" aria-hidden="true"/>
    <div className="br-haze" aria-hidden="true"/>
    <div className="br-pool" aria-hidden="true"/>
    <div className="br-shadow" aria-hidden="true"/>
    <div className="br-foe" aria-hidden="true"><i/></div>
    <div className="br-foe" aria-hidden="true"><i/></div>
    <div className="br-ranger" aria-hidden="true"><i/></div>
    <canvas className="br-dust" aria-hidden="true"/>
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
