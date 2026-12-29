// Trace rays in their orbital plane. In Schwarzschild-radius units,
// inverse radius u obeys u'' = 1.5u² - u. Cache by impact parameter
// so changing the viewing angle only changes where rays meet the disk.
const steps = 256;
const stride = 3 * steps + 1;
const samples = 2048;
let paths;
const bending = new Uint8Array(samples * 2);

function traceRays() {
  if (paths) return paths;
  const table = new Float32Array(samples * stride);
  const step = Math.PI / steps;
  for (let ray = 1; ray < samples; ray++) {
    let u = 0;
    let velocity = samples / (ray * 20);
    for (let i = 1; i < stride; i++) {
      u += step * velocity;
      if (u < 0) {
        // Record the asymptotic direction of each escaping ray. A straight
        // ray traverses pi radians, so the excess angle is the deflection.
        const outgoing = (i - u/(step*velocity)) * step;
        const code = Math.round(65535 * Math.max(0, outgoing - Math.PI) / tau);
        bending[2*ray] = code >> 8;
        bending[2*ray+1] = code & 255;
        break;
      }
      // A captured ray stays inside the horizon. Interpolating back to
      // zero here would invent a bright disk crossing inside the shadow.
      if (u >= 1) {
        table.fill(1,ray*stride+i,(ray+1)*stride);
        break;
      }
      velocity += step * u * (1.5 * u - 1);
      table[ray * stride + i] = u;
    }
  }
  paths = table;
  return table;
}

// Pack inverse radius in two channels for hardware interpolation even
// on phones without floating-point texture filtering.
export function rayTexture() {
  const rays = traceRays();
  const data = new Uint8Array(rays.length * 2);
  for (let i = 0; i < rays.length; i++) {
    const fixed = Math.round(rays[i] * 65535);
    data[2*i] = fixed >> 8;
    data[2*i+1] = fixed & 255;
  }
  return {data,bending,width:stride,height:samples};
}

const tau = 2 * Math.PI;
const shadow = Math.sqrt(27) / 2;
const palette = new Uint32Array(2048);
for (let i = 0; i < palette.length; i++) {
  const intensity = i / 290;
  const channel = gain => Math.round(255 * (1 - Math.exp(-gain * intensity)));
  palette[i] = (255 << 24) | (channel(1.5) << 16) | (channel(1) << 8) | channel(.78);
}

export function createDisk(canvas) {
  traceRays();
  const ctx = canvas.getContext('2d', {alpha:false});
  const {width,height} = canvas;
  const frame = ctx.createImageData(width,height);
  const pixels = new Uint32Array(frame.data.buffer);
  const count = pixels.length;
  const active = new Uint32Array(count);
  const brightness = new Float32Array(count);
  const phase = new Float32Array(count);
  const speed = new Float32Array(count);
  const base = new Float32Array(count);
  const wave = Float32Array.from({length:4096}, (_,i)=>Math.sin(i*tau/4096));
  let size = 0;

  function project(tilt) {
    size = 0;
    const slope = Math.tan(tilt * Math.PI / 180);
    for (let index = 0; index < count; index++) {
      const x = (index % width - width/2) * 12 / height;
      const y = (Math.floor(index/width) - height/2) * 12 / height + .085*x;
      const impact = Math.sqrt(x*x + y*y);
      const ray = Math.round(impact * samples/20);
      const angle = Math.atan2(slope * impact,y);
      const arc = angle * steps / Math.PI;
      const start = ray * stride + Math.floor(arc);
      const fraction = arc % 1;
      const edge = Math.abs(impact - shadow);
      const noise = ((Math.imul(index, 1597334677) ^ Math.imul(index*index, 3812015801)) >>> 0) / 4294967296;

      const halo = 150*Math.exp(-edge*33) + 18*Math.exp(-edge*2);
      base[index] = halo + 19*Math.exp(-Math.abs(y)*1.7 - Math.abs(x)*.25);
      pixels[index] = palette[Math.floor(base[index])];

      for (let pass = 0; pass < 3; pass++) {
        pixels[index] = palette[Math.min(2047,base[index]|0)];
        const offset = start + pass*steps;
        const u = paths[offset]*(1-fraction) + paths[offset+1]*fraction;
        if (u < 1/20 || u > 1/3) continue;
        const radius = 1/u;
        const azimuth = Math.atan2(x*slope,y) + pass*Math.PI;
        const boost = 1 / (1 + .5*x*u);
        const fade = Math.min(1, (20-radius)/9);
        const heat = fade * Math.min(1,(radius-3)*2) * (3.6*u)**2.45;
        const filaments = 1 + .18*Math.sin(53*radius) + .12*Math.sin(139*radius);
        // Thin outer gas transmits the secondary image behind it.
        if (fade < 1 && pass < 2) {
          base[index] += 570*heat*boost*boost*filaments;
          continue;
        }
        if (pass === 0) base[index] *= 0.25;
        active[size++] = index;
        brightness[index] = 570*heat*boost*boost*filaments*(.85+.3*noise);
        phase[index] = (azimuth + 2.5*Math.log(radius))*4096/tau;
        speed[index] = 320*(3*u)**1.5;
        break;
      }
    }
  }

  function draw(time) {
    for (let i = 0; i < size; i++) {
      const index = active[i];
      const angle = phase[index] - time*speed[index];
      const turbulence = 1 + .26*wave[(angle*5)&4095]
        + .18*wave[(angle*17)&4095] + .1*wave[(angle*41)&4095];
      const light = base[index] + brightness[index]*turbulence;
      pixels[index] = palette[Math.min(2047, light|0)];
    }
    ctx.putImageData(frame,0,0);
  }
  return {project,draw};
}
