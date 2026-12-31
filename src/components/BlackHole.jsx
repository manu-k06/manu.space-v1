import LensWorker from './lens.worker.js?worker&inline';
import { deviceQuality, flightResolution } from '../core/quality.mjs';
import { flightCovered, prepared } from '../opening';
import { onPaint, wakeScenes } from '../core/scroll';
import React, { useEffect, useRef } from 'react';
import { createDisk } from './disk';

// Reuse the software ray tracer on devices without WebGL 2.
function softwareRenderer(canvas, compact) {
  canvas.width = compact ? 512 : 1200;
  canvas.height = canvas.width / 2;
  const disk = createDisk(canvas);
  disk.project(6);
  canvas.className = 'software-disk';
  return {
    draw(camera,seconds) {
      const {x,y,roll,radius,plunge,flight} = camera;
      canvas.style.left = x*100+'%';
      canvas.style.top = y*100+'%';
      canvas.style.transform = 'rotate('+roll+'rad) scale('+radius*4.62+') translateY('+plunge*10+'%)';
      disk.draw(seconds+flight*10);
    },
    dispose() {}
  };
}

export function BlackHole({ camera, onSoftware }) {
  const surface = useRef(null);
  useEffect(()=>{
    const host = surface.current;
    let canvas = document.createElement('canvas');
    host.append(canvas);
    let gl,worker,renderer;
    let busy=false,disposed=false;
    let width=1,height=1;
    let lastDraw = -Infinity;
    let previous;
    const quality = deviceQuality();
    const compact = quality.compact;
    const lite = new URLSearchParams(location.search).has('lite');
    let software = false;
    let waitingSince, submittedAt;
    const resolution = flightResolution(quality);
    let lastTick=0;

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = {x:.5,y:.5,inside:false,changed:0};
    function move(event) {
      if (event.pointerType === 'touch' || !camera.current.visible) return;
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.x = (event.clientX-rect.left)/rect.width;
      pointer.y = 1-(event.clientY-rect.top)/rect.height;
      pointer.inside = true;
      pointer.changed = performance.now();
    }
    function leave(event) {
      if (!event.relatedTarget) pointer.inside = false;
    }
    window.addEventListener('pointermove',move,{passive:true});
    window.addEventListener('pointerout',leave);
    window.addEventListener('blur',leave);

    // Once the shader supplies its own sky, stop compositing the CSS panorama.
    const stage=host.parentElement;
    function skyReady(){
      if(stage.classList.contains('live-sky')) return;
      stage.classList.add('live-sky');
      prepared('sky');
    }
    function replaceCanvas() {
      stage.classList.remove('live-sky');
      canvas.removeEventListener('webglcontextlost',fallback);
      const replacement=document.createElement('canvas');
      canvas.replaceWith(replacement);
      canvas=replacement;
    }
    function fallback() {
      if (disposed || software) return;
      if (import.meta.env.MODE === 'profile') window.profileFallback?.(busy, waitingSince);
      software = true;
      busy = false;
      worker?.terminate();
      worker = null;
      renderer?.dispose();
      replaceCanvas();
      gl=null;
      stage.classList.add('software-sky');
      renderer = softwareRenderer(canvas, compact || lite);
      if (!compact && !lite) onSoftware(true);
      wakeScenes();
      prepared('lens');
      prepared('sky');
    }
    function resize() {
      const w=host.clientWidth,h=host.clientHeight;
      if (!w || !h) return;
      const ratio=Math.min(devicePixelRatio,1.6,Math.sqrt(resolution.pixels/(w*h)));
      width=Math.round(w*ratio);
      height=Math.round(h*ratio);
      if (gl && (canvas.width!==width || canvas.height!==height)) {
        canvas.width=width;
        canvas.height=height;
      }
    }
    async function local() {
      if (disposed || software) return;
      if (compact && worker) return fallback();
      worker?.terminate();
      worker=null;
      busy=true;
      replaceCanvas();
      try {
        // Only the fallback path needs the lens shaders on the main thread.
        const {createLens}=await import('./lens');
        if (disposed || software) return;
        gl=canvas.getContext('webgl2',{antialias:false,depth:false,alpha:true});
        if (!gl) return fallback();
        renderer=createLens(gl, fallback, quality);
        prepared('lens');
        canvas.addEventListener('webglcontextlost',fallback,{once:true});
        resize();
      } catch (error) {
        console.warn('Using software disk renderer',error);
        fallback();
      } finally {
        busy=false;
      }
    }
    function initialize() {
      if (lite) return fallback();
      if (!canvas.transferControlToOffscreen || typeof Worker === 'undefined') {
        return compact ? fallback() : local();
      }
      try {
        if (import.meta.env.MODE === 'profile') performance.mark('opening:gpuStart');
        worker=new LensWorker();
        worker.onerror=local;
        worker.onmessageerror=local;
        worker.onmessage=({data})=>{
          if (disposed || software) return;
          if (import.meta.env.MODE === 'profile' && (data === 'sky' || data === 'ready')) {
            window.profileWorker?.(performance.now() - submittedAt);
          }
          if (data==='initialized') prepared('lens');
          if (data==='sky') skyReady();
          if (data==='fallback') local();
          else busy=false;
        };
        const surface=canvas.transferControlToOffscreen();
        busy=true;
        worker.postMessage({surface,quality,origin:location.origin},[surface]);
      } catch {
        local();
      }
    }
    function animate(now, departing) {
      if (departing || motion.matches || !camera.current.visible) {
        pointer.inside=false;
        lastTick=0;
        waitingSince=undefined;
        return false;
      }
      if (!busy && !renderer && !worker) initialize();
      if(import.meta.env.MODE==="profile" && window.skipLens) return true;
      // Never enqueue stale views. The next free tick uses the latest camera.
      // An unresponsive worker or stalled texture must not leave an
      // outstanding frame blocking every subsequent camera update.
      if (!software && (busy || !stage.classList.contains('live-sky'))) {
        waitingSince ??= now;
        if (now - waitingSince > (busy ? 7000 : 20000)) fallback();
      } else {
        waitingSince = undefined;
      }
      if (busy) return true;
      if (flightCovered()) {
        lastTick = 0;
        return true;
      }
      if (!worker && !gl && !camera.current.light) return false;
      const dt=now-lastTick;
      lastTick=now;
      const moving=previous!==camera.current || now-pointer.changed<700;
      if (!moving && !worker && !gl && now-lastDraw<30) return true;
      previous=camera.current;
      if ((worker || gl) && resolution.sample(dt, moving)) resize();
      if(import.meta.env.MODE==="profile") window.profileDraw?.(worker?"worker":gl?"webgl":"software",width,height);
      if (import.meta.env.MODE === 'profile') camera.current.skipClouds = !!window.skipClouds;
      if (worker) {
        busy=true;
        const view = camera.current;
        if (import.meta.env.MODE === 'profile') submittedAt = performance.now();
        worker.postMessage({camera:view,seconds:now/1000,pointer,width,height});
      } else if (renderer.draw(camera.current,now/1000,pointer)) {
        skyReady();
      }
      lastDraw = now;
      return true;
    }

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const unsubscribe=onPaint(animate);
    return ()=>{
      disposed=true;
      stage.classList.remove('live-sky','software-sky');
      worker?.terminate();
      unsubscribe();
      window.removeEventListener('pointermove',move);
      window.removeEventListener('pointerout',leave);
      window.removeEventListener('blur',leave);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost',fallback);
      renderer?.dispose();
      canvas.remove();
    };
  },[camera,onSoftware]);
  return <div className="singularity" ref={surface} aria-hidden="true"/>;
}
