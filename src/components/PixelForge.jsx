import { imageUrl, prepareImages } from '../core/sceneImages';
import MosaicWorker from './mosaic.worker.js?worker&inline';
import { primedOpacity, sceneVariables } from '../core/styles.mjs';
import { decodeImages } from '../core/assets';
import { featureFrame, galleryLayout, galleryShot, prepareRow, rowFrame } from '../core/gallery.mjs';
import React from 'react';
import '../styles/pixelforge.css';

// PixelForge catalog IDs. The empty slot becomes the wordmark.
const rows = [
  ['8876f579','ea531221','71c2130a','24b62d62','20307377'],
  ['4f5632c4','afc3678d','c150d944','f683d415','c8a6edfc'],
  ['f7083be2','067746f4',null,'f3f5d7d8','033426a8'],
  ['12009c95','70ba8874','8258e862','862007fd','53a6b9f7'],
  ['2de42e9f','3c728e0a','7a968b1b','e247c222','96a15f88']
];
const feature = rows[1][2];

export function createGallery(root,world,wake) {
  const set = sceneVariables(root);
  const canvas=root.querySelector('.pf-mosaic');
  const images=[...root.querySelectorAll('.pf-gallery img')];
  const runnerUI = world.querySelectorAll('.cf-meta, .cf-foot, .br-title');
  const hero=root.querySelector('.pf-hero');
  const crop=hero.parentElement;
  const bands = [...root.querySelectorAll('.pf-row')];
  const glow = root.querySelector('.pf-glow');
  const uiRoot = root.querySelector('.pf-ui');
  const heading = uiRoot.querySelector('.pf-heading');
  const backdrops = root.querySelectorAll('.pf-backdrop, .pf-shade');
  const details = uiRoot.querySelectorAll('.cf-meta, .cf-foot');
  let layout, lastOrbit;
  let galleryPack;
  let loaded=false,ready=false,last,width,height,staticMode;
  const controller = new AbortController();
  let worker,busy=false,pending,submitted;
  function dispose() {
    worker?.terminate();
    worker=null;
    ready=false;
    canvas.hidden=true;
  }
  // Reveal the centre tiles first and spread network/decode work over
  // successive frames, without waiting for slow images in a previous row.
  async function loadWall() {
    const ordered = [...images].sort((a,b) =>
      Math.abs(a.style.getPropertyValue('--col')) - Math.abs(b.style.getPropertyValue('--col')));
    for (let start = 0; start < ordered.length; start += 4) {
      await new Promise(requestAnimationFrame);
      if (controller.signal.aborted) return;
      const batch = ordered.slice(start, start + 4);
      for (const image of batch) image.src = imageUrl('/pixelforge/' + image.dataset.id + '.webp');
      decodeImages(batch, controller.signal);
    }
  }
  // Keep a native-size surface through both zoom directions. A CSS-scaled
  // image otherwise gets rasterized again as it crosses browser tile sizes.
  async function cacheFeature(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (controller.signal.aborted) return;
    hero.width = image.naturalWidth;
    hero.height = image.naturalHeight;
    const ctx = hero.getContext('2d', {alpha: false});
    const paint = () => {
      ctx.drawImage(image, 0, 0);
      hero.dataset.ready = 'true';
    };
    hero.addEventListener('contextrestored', paint, {signal: controller.signal});
    paint();
  }
  async function load(w,h,reduced) {
    loaded=true;
    await Promise.all([galleryPack, prepareImages('genesis')]);
    if (controller.signal.aborted) return;
    const featureUrl = imageUrl('/pixelforge/' + feature + '.webp');
    cacheFeature(featureUrl).catch(error => console.error('PixelForge artwork failed', error));
    loadWall();
    document.fonts.load('1em "Bebas Neue"').catch(()=>{});
    // Retain the CSS crossfade if offscreen drawing is unavailable.
    if (reduced || !canvas.transferControlToOffscreen) return;
    try {
      worker=new MosaicWorker();
      worker.onerror=dispose;
      worker.onmessage=({data})=>{
        if (data==='fallback') return dispose();
        if(import.meta.env.MODE==="profile") window.profileMosaic?.();
        busy=false;
        if (!ready) {
          ready=true;
          last=undefined;
          wake();
        }
        if (pending) render(pending);
      };
      const surface=canvas.transferControlToOffscreen();
      const urls=['/genesis/forest.webp','/genesis/ranger.webp',featureUrl].map(path => new URL(imageUrl(path), location.origin).href);
      worker.postMessage({canvas:surface,urls,w,h,t:0},[surface]);
      busy=true;
    } catch {dispose()}
  }
  function render(frame) {
    if (busy) {
      pending=frame;
      return;
    }
    pending=null;
    if (submitted && submitted.w===frame.w && submitted.h===frame.h && submitted.t===frame.t) return;
    submitted=frame;
    busy=true;
    worker.postMessage(frame);
  }
  function draw({ gallery, leaving, loadGallery, renderGallery }, reduced, w, h, orbit) {
    const inert=!reduced && (gallery<.86 || leaving);
    // Keep focus changes local to the UI. The wallpaper layers are decorative.
    if (uiRoot.inert !== inert) uiRoot.inert = inert;
    const t = reduced ? 1 : gallery;
    // Fetch the pack ahead of the costly canvas and wallpaper decodes.
    if (loadGallery) galleryPack ??= prepareImages('pixelforge');
    if (!loaded && renderGallery) load(w,h,reduced);
    if (!t && last === 0) return;
    const resized = w !== width || h !== height;
    const held = last === t && !resized && reduced === staticMode;
    if (held && orbit === lastOrbit) return;

    // During the pullback only these layers fade. Avoid invalidating
    // inherited styles on every wallpaper as the sky becomes visible.
    const shot = galleryShot(t, orbit);
    // Stagger the full-screen gradients before their fade on the return
    // from orbit. Keep the much smaller type layers warm throughout.
    backdrops.forEach((layer, index) => {
      const warm = !reduced && t === 1 && orbit < (index === 0 ? .31 : .28);
      layer.style.opacity = primedOpacity(shot.backdrop, warm);
    });
    const primeText = !reduced && t > .59;
    heading.style.opacity = primedOpacity(shot.heading, primeText);
    const detailOpacity = primedOpacity(shot.details, primeText && t > .69);
    details.forEach(layer => { layer.style.opacity = detailOpacity; });
    lastOrbit = orbit;
    if (held) return;
    if (!layout || resized) {
      layout = galleryLayout(w, h);
      hero.style.width = layout.imageWidth + 'px';
      hero.style.height = layout.imageHeight + 'px';
      set('tw', layout.width + 'px');
      set('th', layout.height + 'px');
      set('step', layout.step + 'px');
    }
    const previous = last;
    width = w;
    height = h;
    last = t;
    staticMode = reduced;

    root.style.visibility = t ? 'visible' : 'hidden';
    root.classList.toggle('pulling', !reduced && t > .38);
    crop.classList.toggle('zooming', !reduced && t > 0 && shot.pull < 1);
    const crossing = !reduced && t > 0;
    // Stop compositing the hidden forest once the wall is opaque. On
    // reverse, warm the sprites before the mosaic exposes the forest.
    const warmForest = t < .66;
    world.style.opacity = crossing ? primedOpacity(shot.forest, warmForest) : '';
    const ui = crossing ? primedOpacity(shot.ui, warmForest) : '';
    runnerUI.forEach(layer => { layer.style.opacity = ui; });

    // Keep the worker surface attached across the pullback. Only submit
    // frames while the mosaic can change, including its endpoint on return.
    const attached = ready && crossing;
    if (canvas.hidden === attached) canvas.hidden = !attached;
    if (attached) canvas.style.opacity = primedOpacity(shot.mosaic, t < .6);
    if (attached && t < .47) {
      render({w, h, t: shot.flight});
    } else {
      pending = null;
    }
    glow.style.opacity = shot.glow;
    glow.style.transform = `scale(${.36 + 1.4 * shot.flight})`;
    crop.style.setProperty('--castle', t > .055 ? Math.max(.001, shot.castle) : 0);

    // Skip the wall during the breakup, including on a direct jump to Work.
    if (!resized && previous <= .3 && t <= .3) return;
    const frame = featureFrame(layout, shot.pull);
    crop.style.transform = `translateY(${frame.offset}px) scale(${frame.x},${frame.y})`;
    hero.style.transform = `scale(${frame.imageX},${frame.imageY})`;
    bands.forEach((band, row) => {
      const {opacity, scale, offset, roll} = rowFrame(t, row);
      const prime = !reduced && prepareRow(t, row);
      band.classList.toggle('primed', prime);
      band.classList.toggle('moving', scale !== 1);
      band.style.opacity = primedOpacity(opacity, prime);
      band.style.transform = scale === 1 ? '' : `translateY(${offset}%) rotate(${roll}deg) scale(${scale})`;
    });
    heading.style.transform = `translateY(-50%) scale(${.88 + .12 * (orbit > 0 ? 1 : shot.heading)})`;
  }
  return {draw,dispose(){controller.abort(); dispose()}};
}

export function PixelForge({root,project}) {
  return <section className="pf" ref={root} aria-label="PixelForge">
    <div className="pf-backdrop" aria-hidden="true"/>
    <div className="pf-gallery" aria-hidden="true">
      {rows.map((row,y)=><div className="pf-row" key={y}>
        {row.map((id,x)=>{
          if (!id || id === feature) return null;
          const col = x - 2, line = y - 2;
          const offset = col * (line === 0 ? 1.63 : 1.065);
          return <img alt="" key={id} data-id={id} decoding="async" fetchpriority="low"
            style={{
              '--col': offset, '--line': Math.sign(line), '--extra': Math.max(0, Math.abs(line) - 1),
              '--angle': (-col * 10) + 'deg', '--depth': Math.abs(col)
            }}/>;
        })}
      </div>)}
    </div>
    <div className="pf-crop" aria-hidden="true"><canvas className="pf-hero"/></div>
    <div className="pf-glow" aria-hidden="true"/>
    <canvas className="pf-mosaic" hidden aria-hidden="true"/>
    <div className="pf-ui">
      <div className="pf-heading">
        <h2>PixelForge</h2>
        <p>AI-curated wallpapers</p>
      </div>
      <div className="cf-meta mono"><span>03 / Selected work</span><span>{project.meta}</span></div>
      <div className="cf-foot">
        <span className="mono">Python · Gemini · Supabase</span>
        <div>
          <a href={project.link} target="_blank" rel="noreferrer">Explore gallery</a>
          <a href={'https://github.com/'+project.repo} target="_blank" rel="noreferrer">GitHub</a>
        </div>
      </div>
    </div>
    <div className="pf-shade" aria-hidden="true"/>
  </section>;
}
