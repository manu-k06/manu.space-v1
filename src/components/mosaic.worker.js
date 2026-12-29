import { ease, mix } from '../core/math.mjs';
// Sample the two scenes once per viewport, never read pixels during playback.
function mosaic(width,height,forest,ranger,castle) {
  const cols = Math.round(Math.min(104,Math.sqrt(5600*width/height)));
  const lines = Math.round(cols*height/width);
  const sample = new OffscreenCanvas(cols,lines);
  const g=sample.getContext('2d',{willReadFrequently:true});
  function cover(image,x,y) {
    const ratio=Math.max(cols/image.width,lines/image.height);
    const w=image.width*ratio, h=image.height*ratio;
    g.drawImage(image,(cols-w)*x,(lines-h)*y,w,h);
  }
  // Match the graveyard camera and standing pose at the end of the run.
  g.save();
  g.translate(cols*.37,lines*.75);
  g.scale(1.34,1.34);
  g.translate(-cols*.5,-lines*.75);
  cover(forest,.5,.72);
  g.restore();
  const size = width / height <= .8
    ? Math.min(.24 * lines, .46 * cols)
    : Math.min(.27 * lines, .42 * cols);
  g.drawImage(ranger,0,ranger.height/2,ranger.width/6,ranger.height/4,
    cols*.5-.4*size,lines*.75-.9*size,.8*size,size);
  const read=()=>g.getImageData(0,0,cols,lines).data;
  const from=read();
  cover(castle,.64,.5);
  const into=read();
  let seed=181;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  const cells=[];
  for(let y=0;y<lines;y++) for(let x=0;x<cols;x++) {
    const u=(x+.5)/cols, v=(y+.5)/lines;
    // Measure in screen space so the wave stays circular in portrait.
    const aspect = width / height;
    const dx = (u - .5) * aspect;
    const dy = v - .62;
    const distance = Math.hypot(dx, dy) / Math.hypot(.5 * aspect, .62);
    const angle = Math.atan2(dy, dx) + (random() - .5) * .62;
    const depth = random();
    const reach = (.045 + .35 * depth ** 2) * Math.min(1, aspect);
    cells.push({
      x: u, y: v, i: 4 * (y * cols + x), depth,
      delay: .29 * distance + random() * .065,
      dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach
    });
  }
  return {from,into,cells,cols,lines};
}

function dissolve(canvas,grid,t) {
  const {from,into,cells,cols,lines}=grid;
  const w=canvas.width,h=canvas.height;
  const ctx=canvas.getContext('2d');
  // Reuse one raster instead of constructing thousands of CSS colors per frame.
  const frame=grid.frame ??= ctx.createImageData(w,h);
  const pixels=grid.words ??= new Uint32Array(frame.data.buffer);
  const rgba=grid.rgba ??= new Uint8ClampedArray(4);
  const packed=grid.packed ??= new Uint32Array(rgba.buffer);
  rgba[3]=255;
  pixels.fill(0);
  const pitch = Math.max(w / cols, h / lines);
  for(const p of cells) {
    const u=ease(t,p.delay,.64+p.delay);
    const flight=4*u*(1-u);
    const k=ease(u,.2,.8);
    const light = 1 + flight * (.45 + p.depth * 1.55);
    const bend = (u - .5) * 1.65;
    const i=p.i;
    const r=mix(from[i],into[i],k),g=mix(from[i+1],into[i+1],k),b=mix(from[i+2],into[i+2],k);
    const size = Math.ceil(pitch * (1.015 - flight * (.92 - .32 * p.depth)));
    const x = Math.round(p.x * w + (p.dx - bend * p.dy) * flight * h - size / 2);
    const y = Math.round(p.y * h + (p.dy + bend * p.dx) * flight * h - size / 2);
    if (x>=w || y>=h || x+size<=0 || y+size<=0) continue;
    const right=Math.min(w,x+size), bottom=Math.min(h,y+size);
    rgba[0]=r*light;
    rgba[1]=g*light;
    rgba[2]=b*light;
    const color=packed[0];
    for(let row=Math.max(0,y);row<bottom;row++) {
      const end=row*w+right;
      for(let j=row*w+Math.max(0,x);j<end;j++) pixels[j]=color;
    }
  }
  ctx.putImageData(frame,0,0);
}

// Decode and sample the originals away from the scrolling thread.
let canvas,assets,grid,width,height;
self.onmessage=async ({data})=>{
  try {
    if (data.canvas) {
      canvas=data.canvas;
      assets=await Promise.all(data.urls.map(async url=>{
        const response=await fetch(url);
        return createImageBitmap(await response.blob());
      }));
    }
    if (width!==data.w || height!==data.h) {
      width=data.w;
      height=data.h;
      grid=mosaic(width,height,...assets);
      const scale=Math.min(1,640/width,520/height);
      canvas.width=Math.round(width*scale);
      canvas.height=Math.round(height*scale);
    }
    dissolve(canvas,grid,data.t);
    self.postMessage('ready');
  } catch {
    self.postMessage('fallback');
  }
};
