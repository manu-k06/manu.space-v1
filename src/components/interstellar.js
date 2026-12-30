import volume from './medium.frag?raw';
import points from './particles.vert?raw';
import stars from './particles.frag?raw';

function randomSequence() {
  let seed = 135;
  return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// Periodic, band-limited 3D noise. The shader samples this volume at
// different frequencies instead of computing procedural noise per ray.
function noiseVolume(random) {
  const data = new Uint8Array(64**3);
  for (const stride of [4,2,1]) {
    const n = 64/stride;
    const grid = new Float32Array(n**3);
    for (let i = 0; i < grid.length; i++) grid[i] = random();
    for (let z=0;z<64;z++) {
      const a = Math.floor(z/stride)*n*n, b = (a+n*n)%grid.length;
      const f = z%stride/stride;
      for (let y=0;y<64;y++) {
        const c = Math.floor(y/stride)*n, d = (c+n)%(n*n);
        const g = y%stride/stride;
        for (let x=0;x<64;x++) {
          const l = Math.floor(x/stride), r = (l+1)%n;
          const h = x%stride/stride;
          const u = (grid[a+c+l]*(1-h)+grid[a+c+r]*h)*(1-g)
                  + (grid[a+d+l]*(1-h)+grid[a+d+r]*h)*g;
          const v = (grid[b+c+l]*(1-h)+grid[b+c+r]*h)*(1-g)
                  + (grid[b+d+l]*(1-h)+grid[b+d+r]*h)*g;
          data[z*4096+y*64+x] += ((1-f)*u+f*v)*stride*36;
        }
      }
    }
  }
  return data;
}

export function interstellar(gl,link,count) {
  const random = randomSequence();
  const air = link(gl,volume);
  const dust = link(gl,stars,points);
  function uniforms(program,names) {
    gl.useProgram(program);
    return Object.fromEntries(names.split(' ').map(key=>[key,gl.getUniformLocation(program,key)]));
  }
  const a = uniforms(air,'eye scale flight seconds stroke dt strength history fog axis hasWake');
  gl.uniform1i(a.history,6);
  gl.uniform1i(a.fog,7);
  const d = uniforms(dust,'eye scale flight seconds medium height axis exposure');
  gl.uniform1i(d.medium,6);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  // The shader wraps depth every 20 units and fades to zero at 9.
  // Lay out quarter-unit slices twice so a wrap is still one contiguous draw.
  const slices=80;
  const bins=Array.from({length:slices},()=>[]);
  for (let i=0;i<count;i++) {
    const x=(random()-.5)*12,y=(random()-.5)*8,z=random()*20;
    bins[Math.floor(z*4)].push(x,y,z,random());
  }
  const positions=new Float32Array(count*8);
  const offsets=[0];
  for(let i=0;i<slices*2;i++) {
    const bin=bins[i%slices];
    positions.set(bin,offsets[i]*4);
    offsets.push(offsets[i]+bin.length/4);
  }
  gl.bufferData(gl.ARRAY_BUFFER,positions,gl.STATIC_DRAW);
  gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribDivisor(0,1);
  gl.bindVertexArray(null);

  gl.activeTexture(gl.TEXTURE7);
  const noise = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D,noise);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,64,64,64,0,gl.RED,gl.UNSIGNED_BYTE,noiseVolume(random));
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  const target = gl.TEXTURE_2D;
  const fb = gl.createFramebuffer();
  const fields = [gl.createTexture(),gl.createTexture()];
  let width,height,index=0,last=0,inside=false;
  let hasWake=false;
  let x=.5,y=.5,panX=0,panY=0;
  const axis = new Float32Array(3);
  let exposure = 0, lastFlight = 0;
  const distance = f => 20*f + 96*Math.max(0,f-.38)**2 + 300*Math.max(0,f-.69)**3;
  const eye = new Float32Array(3);
  function view(loc,flight,seconds) {
    gl.uniform3fv(loc.eye,eye);
    gl.uniform3fv(loc.axis,axis);
    gl.uniform2f(loc.scale,gl.canvas.width/gl.canvas.height,1);
    gl.uniform1f(loc.flight,flight);
    gl.uniform1f(loc.seconds,seconds);
  }
  return {
    eye,
    update(flight,seconds,pointer,cx,cy,radius,skipClouds) {
      axis.set([cx,cy,radius]);
      // Clouds are soft. Bound their ray-march cost separately from the sharp stars.
      const divisor=Math.max(4,Math.sqrt(gl.canvas.width*gl.canvas.height/26000));
      const w=Math.ceil(gl.canvas.width/divisor),h=Math.ceil(gl.canvas.height/divisor);
      gl.activeTexture(gl.TEXTURE6);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      if (width!==w || height!==h) {
        width=w;
        height=h;
        gl.clearColor(128/255,128/255,0,0);
        for (const texture of fields) {
          gl.bindTexture(target,texture);
          gl.texImage2D(target,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
          gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
          gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
          gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
          gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,target,texture,0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
      }
      const dt = Math.min(.12,seconds-last);
      const ease = 1-Math.exp(-dt*3.2);
      const strength = Math.min(1,Math.max(0,(.73-flight)/.21));
      panX += ((pointer.inside ? pointer.x-.5 : 0)-panX)*ease;
      panY += ((pointer.inside ? pointer.y-.5 : 0)-panY)*ease;
      const t = flight*Math.PI;
      eye[0] = .46*Math.sin(4*t)*Math.sin(t)+.043*Math.sin(seconds*.45)+.23*panX*strength;
      eye[1] = .24*Math.sin(6*t)*Math.sin(t)+.027*Math.sin(seconds*.31)+.17*panY*strength;
      // Integrate a progressively steeper approach directly from scroll position.
      // Only the shutter blur has inertia, so reversing retraces the same path.
      const z = distance(flight);
      const speed = (z-distance(lastFlight))/Math.max(dt,.008);
      exposure += (Math.max(-.8,Math.min(.8,speed*.021))-exposure)*(1-Math.exp(-dt*15));
      if (seconds-last>.35) exposure = 0;
      lastFlight = flight;
      eye[2] = z+.10*Math.sin(seconds*.33);
      gl.useProgram(air);
      // Flight zero disables both volume integrations, leaving stars and lens intact.
      view(a,import.meta.env.MODE === 'profile' && skipClouds ? 0 : flight,seconds);
      if (!inside || seconds-last>.35) {
        x=pointer.x;
        y=pointer.y;
      }
      inside = pointer.inside;
      if (inside && !hasWake) {
        hasWake = true;
        gl.uniform1i(a.hasWake, 1);
      }
      last = seconds;
      gl.uniform4f(a.stroke,pointer.x,pointer.y,x,y);
      gl.uniform1f(a.dt,dt);
      gl.uniform1f(a.strength,inside?strength:0);
      x=pointer.x;
      y=pointer.y;
      gl.bindTexture(target,fields[index]);
      index=1-index;
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,target,fields[index],0);
      gl.viewport(0,0,w,h);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.bindTexture(target,fields[index]);
    },
    draw(flight,seconds) {
      if (flight>=.872) return;
      gl.useProgram(dust);
      view(d,flight,seconds);
      gl.uniform1f(d.exposure,exposure);
      gl.uniform1f(d.height,gl.canvas.height);
      gl.bindVertexArray(vao);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);
      const slice=Math.floor(eye[2]*4);
      const start=((slice%slices)+slices)%slices;
      const first=offsets[start];
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,first*16);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,offsets[start+37]-first);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(air);
      gl.deleteProgram(dust);
      gl.deleteFramebuffer(fb);
      for (const texture of [...fields,noise]) gl.deleteTexture(texture);
    }
  };
}
