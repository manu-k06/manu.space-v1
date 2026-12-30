import fragment from './earth.frag?raw';
import vertex from './earth.vert?raw';

let renderer;
async function initialize({canvas, preloading, compact, textures: packed, origin}){
  const gl=canvas.getContext('webgl2',{alpha:false,depth:false,antialias:false});
  if(!gl) throw Error('WebGL2 unavailable');
  canvas.addEventListener('webglcontextlost',()=>self.postMessage('failed'));
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniform=name=>gl.getUniformLocation(program,name);
  gl.uniform2f(uniform('home'), 76.41, 10.23);
  gl.uniform1f(uniform('solar'), .022);
  const focus=uniform('focus'),size=uniform('size'),travel=uniform('travel'),seconds=uniform('seconds');
  const maps=packed ?? {dayMap:'/earth/daymap.webp',nightMap:'/earth/nightmap.webp',
    clouds:'/earth/clouds.webp',stars:'/deep-space.jpg',kerala:'/earth/kerala.jpg'};
  const limit=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  // Overlap network latency, but only keep one decoded bitmap at a time.
  const textures = Object.entries(maps);
  async function download(url) {
    const resource = new URL(url, origin);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(resource, {cache: attempt ? 'reload' : 'force-cache'});
        if (!response.ok) throw Error(response.statusText);
        return await response.blob();
      } catch (error) {
        if (attempt) throw error;
      }
    }
  }
  const downloads = textures.map(([,url]) => download(url).catch(() => null));
  function upload(unit, name, image) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    try {
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    } finally {
      image.close();
    }
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,name === 'stars' ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    if (['terrain','cities','kerala','periyar','relief'].includes(name)) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    }
    // The sky is magnified throughout the orbit. Keep only the native level.
    if (name !== 'stars') gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(uniform(name),unit);
  }

  const widths = compact
    ? {dayMap:2048, nightMap:2048, clouds:1536, stars:3072, kerala:2880, terrain:2304, cities:3072, periyar:2496, relief:1024}
    : {dayMap:4096, nightMap:4096, clouds:3072, stars:4096, kerala:2880, terrain:3840, cities:4096, periyar:3840, relief:1280};
  const reliefMix = uniform('reliefMix');
  const detailMix = uniform('detailMix');
  const localZoom = uniform('localZoom');

  // Reserve separate units so either refinement can fail without disabling
  // the other. Only decode one bitmap at a time, even on a warm cache.
  async function refine(urls, names, firstUnit, message) {
    const blobs = await Promise.all(names.map(name => download(urls[name])));
    for (const [index, name] of names.entries()) {
      const bitmap = await createImageBitmap(blobs[index], {resizeWidth: Math.min(widths[name], limit)});
      upload(firstUnit + index, name, bitmap);
      if (gl.getError() !== gl.NO_ERROR) throw Error(name);
    }
    self.postMessage(message);
  }
  async function loadDetail({detail, periyar}) {
    try {
      await refine(detail, ['terrain', 'cities'], textures.length, 'detail');
    } catch (error) {
      console.warn('Using global Earth maps', error);
    }
    try {
      await refine({periyar}, ['periyar'], textures.length + 2, 'periyar');
    } catch (error) {
      console.warn('Keeping the wider Kerala view', error);
      return;
    }
    // Optional hill shading never delays the higher-priority satellite image.
    try {
      await refine({relief: '/earth/relief.webp'}, ['relief'], textures.length + 3, 'relief');
    } catch (error) {
      console.warn('Using satellite colours without terrain shading', error);
    }
  }
  for (const [unit,[name,url]] of textures.entries()) {
    const blob = await downloads[unit];
    if (!blob) throw Error(url);
    const width = Math.min(limit, widths[name]);
    const resize = name === 'stars' ? width < 4096
      : !packed || limit < 2048;
    const image = await createImageBitmap(blob, resize ? {resizeWidth:width} : {});
    if (import.meta.env.MODE === 'profile' && name === 'stars') {
      self.postMessage({skyWidth: image.width});
    }
    upload(unit, name, image);
    // Reserve the final step for the first rendered frame.
    self.postMessage({ progress: (unit + 1) / (textures.length + 1) });
    // Avoid queueing several large uploads in one display interval.
    if (unit < textures.length - 1) {
      if (preloading && compact && self.requestAnimationFrame) {
        await new Promise(resolve => self.requestAnimationFrame(resolve));
      } else if (!preloading) {
        await new Promise(resolve => setTimeout(resolve, 90));
      }
    }
  }
  if(gl.getError()!==gl.NO_ERROR) throw Error('Earth texture upload failed');
  function draw({w,h,t,time,x=0,y=0,blend=0,zoom=0,relief=0}) {
    if(canvas.width!==w || canvas.height!==h){
      canvas.width=w;
      canvas.height=h;
      gl.viewport(0,0,w,h);
    }
    gl.uniform1f(detailMix, blend);
    gl.uniform1f(reliefMix, relief);
    gl.uniform1f(localZoom, zoom);
    gl.uniform2f(size,w,h);
    gl.uniform2f(focus,x,y);
    gl.uniform1f(travel,t);
    gl.uniform1f(seconds,time);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  return {draw, loadDetail};
}

self.onmessage=async ({data})=>{
  try {
    if(data.canvas) renderer=await initialize(data);
    renderer.draw(data);
    self.postMessage('drawn');
    if (data.canvas) renderer.loadDetail(data);
  } catch(error){
    console.warn('Earth renderer failed',error);
    self.postMessage('failed');
  }
};
