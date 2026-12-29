import { createLens } from './lens';

let canvas, renderer, announced=false;
self.onmessage=({data})=>{
  try {
    if (data.surface) {
      canvas=data.surface;
      const gl=canvas.getContext('webgl2',{antialias:false,depth:false,alpha:true});
      if (!gl) throw new Error('Offscreen WebGL2 unavailable');
      canvas.addEventListener('webglcontextlost',()=>self.postMessage('fallback'));
      renderer=createLens(gl,()=>self.postMessage('fallback'),data.quality,data.origin);
      self.postMessage('initialized');
      return;
    } else {
      if (canvas.width!==data.width || canvas.height!==data.height) {
        canvas.width=data.width;
        canvas.height=data.height;
      }
      const opaque=renderer.draw(data.camera,data.seconds,data.pointer);
      if (opaque && !announced) {
        announced=true;
        self.postMessage('sky');
        return;
      }
    }
    self.postMessage('ready');
  } catch (error) {
    console.warn('Switching to the main-thread renderer',error);
    self.postMessage('fallback');
  }
};
