#version 300 es
precision highp float;
precision highp sampler2D;

uniform vec2 resolution;
uniform vec2 center;
uniform sampler2D paths;
uniform sampler2D grain;
uniform sampler2D plasmaMap;
uniform float seconds;
uniform float flight;
uniform float radius;
uniform float roll;
uniform float tilt;
uniform float plunge;
out vec4 color;

const float PI = 3.14159265;
const float critical = 2.59807621;
const vec3 silver = vec3(.60,.80,1.0);
const vec3 hot = vec3(1.,.945,.82);

mat2 rotate(float a) {
  return mat2(cos(a),sin(a),-sin(a),cos(a));
}

// Sample a ray at the angle where its orbital plane crosses the disk.
// Each additional half-turn gives another, increasingly thin disk image.
float inverseRadius(float impact, float angle) {
  vec2 size = vec2(textureSize(paths,0));
  vec2 uv = vec2(angle/(3.*PI),impact/20.);
  uv = (uv * vec2(size.x-1.,size.y) + .5) / size;
  return dot(textureLod(paths,uv,0.).rg,vec2(256.,1.)/257.);
}

// The base field spans one turn and logarithmic radii 2.24 to 24.
// The second field adds smaller vortices and displaces individual lanes.
float gasAt(vec2 uv, float age, float lod) {
  vec2 eddy = uv*vec2(2.,3.) + vec2(.12*age,.035*age);
  float knot = textureLod(grain,eddy,2.8+lod*.25).r-.5;
  uv += vec2(.007,.012)*knot;
  float stream = textureLod(plasmaMap,uv,lod).r-.5;
  float dust = textureLod(grain,eddy*vec2(3.,8.)+knot*.05,lod*.8).r-.5;
  return 2.65*stream + 1.25*knot + .4*dust;
}

float plasma(float r, float azimuth, float lod) {
  float height = log(r/2.24)/log(24./2.24);
  // Orbital frequency follows r^-3/2. Fade between two staggered parcels
  // before differential rotation stretches their features below a texel.
  float phase = seconds/8.;
  float age = fract(phase);
  float otherAge = fract(phase+.5);
  float turns = .84*pow(3./r,1.5);
  // Keep the inner lanes advancing as the camera crosses the rim.
  float plungeTurns = .12*smoothstep(.795,.896,flight);
  float longitude = azimuth/(2.*PI) + .21*height - .042*seconds - .14*flight - plungeTurns;
  float shear = turns-.336;
  vec2 parcelA = vec2(longitude-shear*(age-.5),height);
  vec2 parcelB = vec2(longitude-shear*(otherAge-.5)+.362,height);
  float mixA = .5-.5*cos(age*2.*PI);
  float density = mix(gasAt(parcelB,otherAge,lod),gasAt(parcelA,age,lod),mixA);
  // Long-lived knots carry across the short-lived shear cycles.
  float knots = textureLod(grain,vec2(longitude,height*.6),4.).r-.5;
  // Broad moving fronts retain a readable direction of travel even
  // when many thin filaments collapse into the same screen pixel.
  float front = azimuth - seconds*.77 + 2.1*log(r);
  float waves = .42*cos(3.*front+.8*sin(5.*height)) + .23*sin(7.*front+3.*height);
  float inner = 1.-smoothstep(3.,10.,r);
  return exp(clamp(density + 1.6*knots + inner*waves,-2.5,1.85));
}

void main() {
  vec2 point = (gl_FragCoord.xy-resolution*center)/radius;
  point.y = -point.y;
  point = rotate(-roll)*point;
  point.y -= .48*plunge;
  point *= critical;
  float impact = length(point);
  if (impact >= 20.) {
    color = vec4(0.);
    return;
  }

  float gap = abs(impact-critical);
  float slope = tan(tilt);
  float angle = atan(slope*impact,point.y);
  float azimuth = atan(point.x*slope,point.y);
  float pixel = critical/radius;
  float width = max(.007,pixel*.82);
  float lod = max(0.,log2(375./radius));
  vec3 light = vec3(0.);
  float transmission = 1.;

  for (int pass=0; pass<3; pass++) {
    float u = inverseRadius(impact,angle + float(pass)*PI);
    // Once captured, the ray table stays at one. Escaping rays stay at
    // zero after their last crossing. Only terminate on saturated samples
    // so interpolated ring pixels retain all three passes.
    if (u >= 1. || (pass > 0 && u == 0.)) break;
    if (u <= 1./24. || u >= .45) continue;
    float r = 1./u;
    float density = smoothstep(2.24,3.02,r)*(1.-smoothstep(10.,24.,r));
    float doppler = 1./(1.+.34*point.x*u);
    float detail = lod + float(pass)*1.6;
    // A ray crossing the near side almost edge-on spans more texture
    // than a ray through the lensed arches. Filter that extra footprint.
    detail += 1.55*(1.-smoothstep(0.,.38,angle));
    float turbulence = plasma(r,azimuth+float(pass)*PI,detail);
    float heat = pow(3.45*u,2.16);
    float intensity = 1.17*heat*doppler*doppler*turbulence;
    vec3 tint = mix(vec3(.43,.57,.81),hot,smoothstep(.065,.32,u));
    tint = mix(tint,silver,.35*smoothstep(1.,1.62,doppler));
    light += transmission*tint*intensity*density;
    float absorption = density*(1.-smoothstep(6.,17.,r));
    transmission *= 1.-absorption;
    if (transmission < .015) break;
  }

  // Unresolved higher-order images merge at the photon ring. Preserve
  // the near-side occlusion so its rim passes behind the foreground gas.
  float limb = 1.-.44*tanh(.45*point.x);
  float ring = .87*exp(-gap/width) + .20*exp(-gap*16.);
  light += silver*ring*transmission*limb;

  // Thin, hot atmosphere around the emitting plane. Its brightness is
  // modulated in orbital coordinates rather than by screen-space noise.
  float plane = abs(point.y-tilt*2.3);
  float haze = exp(-plane*1.85-abs(point.x)*.20);
  float rim = exp(-abs(impact-3.28)*2.7);
  light += silver*(.13*haze+.105*rim)*smoothstep(2.15,3.4,impact)*limb;
  if (plane < .75) {
    vec2 flow = vec2(atan(point.x,3.)/(2.*PI)-.088*seconds,plane*.89);
    float eddies = textureLod(grain,flow,2.+lod).r;
    float veil = exp(-plane/(.028+.38*tilt+pixel*.45)-abs(point.x)*.13);
    light += mix(silver,hot,eddies)*limb*veil*(.43+1.25*eddies);
  }

  // A soft shoulder retains detail in the hottest, approaching plasma.
  light = 1.-inversesqrt(1.+2.75*light+2.45*light*light);
  float shadow = 1.-smoothstep(critical-width,critical+width,impact);
  float opacity = max(shadow,1.-transmission);
  opacity = max(opacity,max(light.r,max(light.g,light.b)));
  color = vec4(light,opacity)*(1.-smoothstep(14.,20.,impact));
}
