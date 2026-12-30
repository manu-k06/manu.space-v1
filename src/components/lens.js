import { flightAssets } from '../core/quality.mjs';
import { interstellar } from './interstellar';
import projection from './space.vert?raw';
import composite from './space.frag?raw';
import source from './accretion.frag?raw';
import { rayTexture } from './disk';

const vertex = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(p,0.,1.);
}`;

// Build a seamless turbulence map once. Several octaves keep structure
// visible when a distant disk samples the coarser mip levels.
function turbulence() {
  const size = 512;
  const field = new Float32Array(size*size);
  let seed = 2251;
  function random() {
    seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
    return seed/4294967296 - .5;
  }
  for (let cells=8; cells<=size; cells*=2) {
    const grid = new Float32Array(cells*cells);
    for (let i = 0; i < grid.length; i++) grid[i] = random();
    for (let y=0; y<size; y++) {
      const row = y*cells/size;
      const top = Math.floor(row)*cells;
      const bottom = (top+cells)%grid.length;
      const fy = row%1;
      for (let x=0; x<size; x++) {
        const column = x*cells/size;
        const left = Math.floor(column);
        const right = (left+1)%cells;
        const fx = column%1;
        const a = grid[top+left]*(1-fx)+grid[top+right]*fx;
        const b = grid[bottom+left]*(1-fx)+grid[bottom+right]*fx;
        field[y*size+x] += (a*(1-fy)+b*fy)*.32;
      }
    }
  }
  const pixels = new Uint8ClampedArray(field.length);
  for (let i = 0; i < field.length; i++) pixels[i] = (field[i] + .5) * 255;
  return pixels;
}

function link(gl,fragment,vert=vertex) {
  const program = gl.createProgram();
  function attach(type,text) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,text);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,vert);
  attach(gl.FRAGMENT_SHADER,fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    const error = gl.getAttachedShaders(program).map(shader=>gl.getShaderInfoLog(shader)).join('\n');
    gl.deleteProgram(program);
    throw new Error(error || 'Could not link the accretion shader');
  }
  return program;
}

export function createLens(gl,onTextureError,quality,origin = location.origin) {
  const program = link(gl,source);
  const optics = link(gl,composite,projection);
  const framebuffer = gl.createFramebuffer();
  // At long range the whole emitter fits in a small square. Keep its
  // pixel scale identical to the main buffer, including subpixel motion.
  const cropSize = 384;
  const crop = gl.createTexture();
  const image = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D,crop);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,cropSize,cropSize,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D,image);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.useProgram(optics);
  gl.uniform1i(gl.getUniformLocation(optics,'image'),2);
  const skyLocations = {};
  for (const name of ['center','radius','roll','plunge','flight','seconds','skyReady','eye','light','gravity','resolution','origin']) {
    skyLocations[name] = gl.getUniformLocation(optics,name);
  }
  gl.uniform1i(gl.getUniformLocation(optics,'galaxy'),3);
  gl.uniform1i(gl.getUniformLocation(optics,'bending'),4);
  gl.uniform1i(gl.getUniformLocation(optics,'medium'),6);
  let previousWidth, previousHeight, attached;
  gl.useProgram(program);
  const locations = {};
  for (const name of ['resolution','center','paths','grain','seconds','flight','radius','tilt','roll','plunge']) {
    locations[name] = gl.getUniformLocation(program,name);
  }

  const rays = rayTexture();
  const target = gl.TEXTURE_2D;
  const paths = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(target,paths);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  gl.texImage2D(target,0,gl.RG8,rays.width,rays.height,0,gl.RG,gl.UNSIGNED_BYTE,rays.data);
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.uniform1i(locations.paths,0);

  const grain = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(target,grain);
  gl.texImage2D(target,0,gl.R8,512,512,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(turbulence().buffer));
  gl.generateMipmap(target);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.uniform1i(locations.grain,1);
  gl.uniform1i(gl.getUniformLocation(program,'plasmaMap'),5);

  const bending = gl.createTexture();
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(target,bending);
  gl.texImage2D(target,0,gl.RG8,rays.height,1,0,gl.RG,gl.UNSIGNED_BYTE,rays.bending);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);

  const requests = new AbortController();
  let disposed = false;
  let uploaded = 0;
  function loadTexture(unit,url,horizontal,vertical) {
    const texture = gl.createTexture();
    gl.activeTexture(unit);
    gl.bindTexture(target,texture);
    gl.texImage2D(target,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,128,255]));
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,horizontal);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,vertical);
    function upload(asset) {
      if (disposed) return;
      gl.activeTexture(unit);
      gl.bindTexture(target,texture);
      gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,asset);
      gl.generateMipmap(target);
      uploaded++;
    }
    if (typeof createImageBitmap === 'function') {
      fetch(new URL(url, origin), {cache: 'force-cache', signal: requests.signal}).then(response => {
        if (!response.ok) throw new Error('Cannot load ' + url);
        return response.blob();
      }).then(blob => createImageBitmap(blob))
        .then(bitmap=>{
          try { upload(bitmap); } finally { bitmap.close(); }
        }).catch(()=>{ if (!disposed) onTextureError?.(); });
    } else {
      const asset=new Image();
      asset.onload=()=>upload(asset);
      asset.onerror=onTextureError;
      asset.src=url;
    }
    return texture;
  }
  const assets = flightAssets(quality);
  const sky = loadTexture(gl.TEXTURE3,assets.sky,gl.MIRRORED_REPEAT,gl.MIRRORED_REPEAT);
  const plasma = loadTexture(gl.TEXTURE5,assets.plasma,gl.REPEAT,gl.CLAMP_TO_EDGE);

  const space = interstellar(gl,link,quality.particles);
  return {
    draw({x,y,radius,roll,tilt,plunge,flight,light,gravity,skipClouds},seconds,pointer) {
      const {width,height} = gl.canvas;
      const offset = .48*plunge*radius;
      if (!previousWidth || flight<.872) space.update(flight,seconds,pointer,
        x-Math.sin(roll)*offset*height/width,1-y-Math.cos(roll)*offset,radius*gravity,skipClouds);
      const diskLight = flight>.8 ? 1 : light;
      const small = radius*height<20 && width*height>cropSize**2;
      const buffer = small ? crop : image;
      const w = small ? cropSize : width;
      const h = small ? cropSize : height;
      const left = small ? Math.round(x*width-w/2) : 0;
      const bottom = small ? Math.round((1-y)*height-h/2) : 0;
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(target,buffer);
      if (!small && (width !== previousWidth || height !== previousHeight)) {
        // The broadest bloom in space.frag samples lod + 6.4. Include
        // both levels for interpolation and skip the unused mip tail.
        const lod = Math.log2(Math.max(1, height / 640));
        gl.texParameteri(target, gl.TEXTURE_MAX_LEVEL, Math.ceil(lod + 6.4));
        gl.texImage2D(target,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.generateMipmap(target);
        previousWidth = width;
        previousHeight = height;
      }
      // Some mobile drivers compile on the first draw. Prime the offscreen
      // disk during loading. The compositor still gates it on diskLight.
      if (!attached || (diskLight > 0 && flight < .896)) {
        gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
        if (attached!==buffer) {
          gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,target,buffer,0);
          attached = buffer;
        }
        gl.viewport(0,0,w,h);
        gl.useProgram(program);
        gl.uniform2f(locations.resolution,w,h);
        gl.uniform2f(locations.center,(x*width-left)/w,((1-y)*height-bottom)/h);
        gl.uniform1f(locations.seconds,seconds);
        gl.uniform1f(locations.flight,flight);
        gl.uniform1f(locations.radius,radius*height);
        gl.uniform1f(locations.roll,roll);
        gl.uniform1f(locations.tilt,tilt);
        gl.uniform1f(locations.plunge,plunge);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.generateMipmap(target);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,width,height);
      gl.useProgram(optics);
      gl.uniform2f(skyLocations.resolution,width,height);
      gl.uniform2f(skyLocations.origin,left,bottom);
      gl.uniform1f(skyLocations.gravity,gravity);
      gl.uniform3fv(skyLocations.eye,space.eye);
      gl.uniform1f(skyLocations.light,diskLight);
      // Keep the loader until both the sky and moving disk have real data.
      const skyReady = uploaded === 2;
      gl.uniform1f(skyLocations.skyReady,skyReady ? 1 : 0);
      gl.uniform2f(skyLocations.center,x,1-y);
      gl.uniform1f(skyLocations.radius,radius*height);
      gl.uniform1f(skyLocations.roll,roll);
      gl.uniform1f(skyLocations.seconds,seconds);
      gl.uniform1f(skyLocations.plunge,plunge);
      gl.uniform1f(skyLocations.flight,flight);
      gl.drawArrays(gl.TRIANGLES,0,3);
      space.draw(flight,seconds);
      return skyReady;
    },
    dispose() {
      space.dispose();
      disposed = true;
      requests.abort();
      gl.deleteTexture(sky);
      gl.deleteTexture(plasma);
      gl.deleteTexture(bending);
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(crop);
      gl.deleteTexture(image);
      gl.deleteProgram(optics);
      gl.deleteTexture(paths);
      gl.deleteTexture(grain);
      gl.deleteProgram(program);
    }
  };
}
