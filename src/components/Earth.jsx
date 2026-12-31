import { imageUrl, prepareImages } from '../core/sceneImages';
import mobileTerrain from '../assets/orbit/terrain.webp?url';
import mobilePeriyar from '../assets/orbit/periyar.webp?url';
import mobileCities from '../assets/orbit/cities.webp?url';
import EarthWorker from './earth.worker.js?worker&inline';
import { deviceQuality, earthResolution } from '../core/quality.mjs';
import { flightReady, warmEarth, prepared } from '../opening';
import React,{useEffect,useRef} from 'react';
import {onPaint,onScene,wakeScenes} from '../core/scroll';
import { keralaZoom } from '../core/kerala.mjs';
import { ease } from '../core/math.mjs';
import { tilePath, tileFrame } from '../core/gallery.mjs';
import { earthPreload, galleryEnd, galleryFadeEnd } from '../core/timeline.mjs';
import '../styles/earth.css';

export function Earth({gallery}){
  const ref=useRef(null);
  useEffect(()=>{
    const quality = deviceQuality();
    const compact = quality.compact;
    const resolution = earthResolution(quality);
    // Give the phone the journey through the projects to prepare the globe.
    const preloadAt = compact ? -4.5 : earthPreload;
    const root=ref.current;
    const wall=gallery.current;
    const tiles=[...wall.querySelectorAll('.pf-gallery img,.pf-crop')];
    const points=tiles.map((tile,i)=>{
      const spark=document.createElement('i');
      const col=Number(tile.style.getPropertyValue('--col'));
      const line=Number(tile.style.getPropertyValue('--line') || -1);
      const path = tilePath(i, col, line);
      spark.style.left = (50 + path.x) + '%';
      spark.style.top = (50 + path.y) + '%';
      spark.style.opacity = 0;
      root.append(spark);
      return {tile, spark, path, phase: 0, opacity: 1, glint: 0};
    });
    let worker,canvas,busy=false,started=false,active=false;
    let t=0,x=0,y=0,w,h,lastT=0,previous=-1,lastDraw=-Infinity;
    let primeSky = false;
    let wallProgress = 0;
    let drawnWidth,drawnHeight,bufferViewport,bufferAspect,bufferDpr;
    let retryTimer, retries = 0;
    function recover() {
      if (disposed) return;
      if (worker) {
        worker.onerror = worker.onmessage = null;
        worker.terminate();
        worker = null;
      }
      busy = false;
      if (retries < 2 && canvas.transferControlToOffscreen) {
        if (import.meta.env.MODE === 'profile') window.profileMap?.('retry');
        retryTimer = setTimeout(start, 300 * ++retries);
        return;
      }
      // Never strand the loader on a browser without WebGL2.
      if (import.meta.env.MODE === 'profile') window.profileMap?.(-1);
      root.classList.remove('live');
      prepared('earth');
    }
    let disposed = false, detailReadyAt = Infinity, blend = 0;
    let reliefReadyAt = Infinity, relief = 0;
    let keralaReadyAt = Infinity, zoom = 0;
    async function start(){
      started=true;
      const packed = compact && await prepareImages('earth');
      if (compact && warmEarth) await flightReady;
      if (disposed) return;
      const textures = packed ? {
        dayMap: imageUrl('/earth/daymap.webp'),
        nightMap: imageUrl('/earth/nightmap.webp'),
        clouds: imageUrl('/earth/clouds.webp'),
        stars: imageUrl('/deep-space.jpg'),
        kerala: imageUrl('/earth/kerala.webp')
      } : null;
      detailReadyAt = keralaReadyAt = reliefReadyAt = Infinity;
      blend = zoom = relief = 0;
      canvas=document.createElement('canvas');
      if(!canvas.transferControlToOffscreen) return recover();
      try{
        worker=new EarthWorker();
        worker.onerror=worker.onmessageerror=recover;
        worker.onmessage=({data})=>{
          if (import.meta.env.MODE === 'profile' && data.skyWidth) {
            window.profileMap?.('sky-' + data.skyWidth);
            return;
          }
          if (data.progress != null) {
            if (import.meta.env.MODE === 'profile') window.profileMap?.(data.progress);
            prepared('earth', data.progress);
            return;
          }
          if (data === 'detail') {
            if (import.meta.env.MODE === 'profile') window.profileMap?.('regional');
            detailReadyAt = performance.now();
            wakeScenes();
            return;
          }
          if (data === 'relief') {
            reliefReadyAt = performance.now();
            previous = -1;
            wakeScenes();
            return;
          }
          if (data === 'periyar') {
            if (import.meta.env.MODE === 'profile') window.profileMap?.('periyar');
            keralaReadyAt = performance.now();
            // A first rAF timestamp can precede this message on a held shot.
            previous = -1;
            wakeScenes();
            return;
          }
          if(data==='failed') return recover();
          busy=false;
          if(import.meta.env.MODE==='profile') window.profileEarth?.();
          if(!canvas.isConnected){
            // Swap only once the replacement has rendered its first frame.
            root.querySelector('canvas')?.remove();
            root.append(canvas);
            root.classList.add('live');
            if (import.meta.env.MODE === 'profile') window.profileMap?.(1);
            prepared('earth');
            wakeScenes();
          }
        };
        const surface=canvas.transferControlToOffscreen();
        busy=true;
        drawnWidth=w;
        drawnHeight=h;
        previous=t;
        worker.postMessage({
          canvas: surface, origin: location.origin, textures, compact, w, h, t, x, y, time: 0,
          periyar: compact ? mobilePeriyar : '/earth/periyar.webp',
          detail: compact ? {terrain: mobileTerrain, cities: mobileCities}
            : {terrain: '/earth/terrain.webp', cities: '/earth/cities.webp'},
          preloading: Boolean(document.getElementById('opening'))
        }, [surface]);
      }catch{recover()}
    }
    function sizeBuffer(){
      const ratio = resolution.ratio(bufferAspect, bufferViewport, bufferDpr);
      w = Math.round(bufferViewport * bufferAspect * ratio);
      h = Math.round(bufferViewport * ratio);
    }
    function draw(now){
      if ((!active && !primeSky) || !worker) return false;
      if(busy) return true;
      // Until the horizon moves, only the foreground tiles change. Reuse
      // the warmed sky texture even when scrubbing the gallery backwards.
      if (!primeSky && t <= .205 && previous <= .205 && w === drawnWidth && h === drawnHeight) return false;
      primeSky = false;
      // Finish the texture dissolve even when the camera is stationary.
      const nextZoom = keralaZoom(t, keralaReadyAt, now);
      const nextBlend = ease((now - detailReadyAt) / 500);
      const nextRelief = ease((now - reliefReadyAt) / 500);
      const blending = nextBlend !== blend || nextZoom !== zoom || nextRelief !== relief;
      relief = nextRelief;
      blend = nextBlend;
      zoom = nextZoom;
      if(t===previous && w===drawnWidth && h===drawnHeight && !blending && t>=1.68) return false;
      if(!blending && t===previous && now-lastDraw<48) return true;
      if (resolution.sample(now - lastDraw, t !== previous)) sizeBuffer();
      drawnWidth=w;
      drawnHeight=h;
      worker.postMessage({w,h,t,x,y,blend,zoom,relief,time:now/1000});
      busy=true;
      lastDraw=now;
      previous=t;
      return true;
    }
    function withdraw(progress) {
      const pull = ease(progress / galleryFadeEnd);
      wall.classList.toggle('departed', progress >= galleryFadeEnd);
      if (progress >= .4) return;

      for (const point of points) {
        const {tile, spark, path} = point;
        const frame = tileFrame(path, progress, pull);
        if (frame.glint !== point.glint) {
          spark.style.opacity = frame.glint;
          point.glint = frame.glint;
        }
        // Keep the perspective transform and the feature crop independent
        // from the orbit motion, including when scrolling back into the wall.
        if (progress === 0) {
          tile.style.removeProperty('translate');
          tile.style.removeProperty('scale');
          tile.style.removeProperty('rotate');
          tile.style.removeProperty('opacity');
        } else if (frame.phase !== 1 || point.phase !== 1) {
          if (frame.phase !== point.phase) {
            tile.style.translate = `${path.x * frame.phase}vw ${path.y * frame.phase}svh`;
            tile.style.scale = frame.scale;
          }
          tile.style.rotate = frame.angle + 'deg';
          if (frame.opacity !== point.opacity) tile.style.opacity = frame.opacity;
        }
        point.phase = frame.phase;
        point.opacity = frame.opacity;
      }
    }
    const offScene=onScene(({distance,viewport,aspect,reduced,camera:path})=>{
      // The camera holds while the locator draws, and again after the pan.
      t=reduced?0:path.t;
      if(t>=1.68 && t<=1.755) t=1.68;
      if(t>=1.975 && t<=2.08) t=2;
      x=path.x;
      y=path.y;
      // On a direct return from orbit keep the wall detached behind the
      // flight. Reset the tiles only when the project track needs them.
      if ((distance >= 0 || reduced) && t !== wallProgress) {
        if (wallProgress < .4 || t < .4) withdraw(t);
        wallProgress = t;
      }
      if(t!==lastT){
        root.classList.toggle('in-orbit',t>0);
        lastT=t;
      }
      // The wall holds still from galleryEnd to orbitStart. Attach the
      // canvas and warm its final textures here, then detach at the same
      // boundary on reverse scroll before the rows begin to move.
      const ready = !reduced && distance >= galleryEnd;
      // Allocate the glint layers during the still shot, before any tile moves.
      root.classList.toggle('glints', ready && t < .4);
      if (ready !== root.classList.contains('orbit-ready')) {
        root.classList.toggle('orbit-ready', ready);
        primeSky = ready && t === 0;
      }
      active=t>0;
      if(reduced || (distance<preloadAt && (!warmEarth || started))) return;
      if (bufferViewport === viewport && bufferAspect === aspect && bufferDpr === devicePixelRatio) return;
      bufferViewport = viewport;
      bufferAspect = aspect;
      bufferDpr = devicePixelRatio;
      sizeBuffer();
      if(!started) start();
    });
    const offPaint=onPaint(draw);
    return ()=>{
      disposed = true;
      clearTimeout(retryTimer);
      offScene();
      offPaint();
      worker?.terminate();
      root.querySelector('canvas')?.remove();
      root.classList.remove('live','in-orbit','orbit-ready','glints');
      for(const {spark} of points) spark.remove();
      withdraw(0);
    };
  },[gallery]);
  return <div ref={ref} className="earth" aria-hidden="true"/>;
}
