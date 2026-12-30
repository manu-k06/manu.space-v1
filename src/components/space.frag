#version 300 es
precision highp float;

uniform sampler2D image;
uniform sampler2D galaxy;
uniform sampler2D medium;
uniform float light;
uniform float gravity;
uniform vec2 resolution, origin;
uniform vec3 eye;
uniform sampler2D bending;
uniform float radius;
uniform vec2 center;
uniform float roll;
uniform float flight;
flat in vec2 axis, coverage, drift, bankRotation;
flat in float travel, level, skyZoom;
uniform float skyReady;
out vec4 color;

const float critical = 2.59807621;
const float tau = 6.28318531;

mat2 rotation(float angle) {
  return mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
}

// Invert the screen projection and back-trace incoming light into the
// distant galaxy. Far outside the tabulated region use weak deflection.
vec3 starlight(vec2 uv, vec2 size, vec3 disk, float opacity) {
  vec4 air = textureLod(medium,uv,0.);
  // Opaque disk pixels can still have foreground gas. Only skip the
  // background when the complete compositing equation reduces to disk.
  if (opacity >= 1. && air.b == 0. && air.a == 0.) return disk;
  vec2 aspect = vec2(size.x/size.y,1.);
  vec2 ray = (uv-axis)*aspect;
  float distance = max(length(ray),.00001);
  vec2 wake = (air.rg*255.-128.)/127.;
  // Before gravity starts, projection is linear. Evaluate the sky directly
  // without sampling the deflection table or bending every ray.
  vec2 sky = (uv-.5)*aspect;
  float rim = 0.;
  float behind = smoothstep(-.35,.4,inversesqrt(1.+2.25*distance*distance));
  if (gravity > 0.) {
    float b = distance*size.y*critical/max(.0001,radius*gravity);
    if (b <= critical && flight>=.55) return disk;
    float count = float(textureSize(bending,0).x);
    vec2 code = textureLod(bending,vec2(b/20.+.5/count,.5),0.).rg;
    float angle = dot(code,vec2(256.,1.)/257.)*tau;
    angle = mix(angle,2./b,smoothstep(16.,20.,b));
    float incoming = atan(distance*1.5) - angle*gravity;
    float projection = cos(incoming);
    vec2 warped = ray/distance * sin(incoming) / (1.5*max(.32,abs(projection)));
    sky = (axis-.5)*aspect + mix(ray,warped,gravity);
    rim = 1.-smoothstep(critical,critical+.8,b);
    behind = smoothstep(-.35,.4,projection)*smoothstep(critical,critical+.035,b);
  }
  sky += .037*eye.xy - .038*wake;
  sky = mat2(bankRotation, -bankRotation.y, bankRotation.x)*sky/skyZoom;
  sky += vec2(.053*travel,-.04*travel);
  if (aspect.x < .8) sky = vec2(-sky.y,sky.x);
  sky = sky*coverage*vec2(1.,-1.)+.5;

  // Keep a coherent star field while the nearer dust moves at a
  // slightly different angular speed. Mip filtering limits shimmer.
  vec3 deep = textureLod(galaxy,sky+drift,max(0.,level-.32)+2.2*rim).rgb;
  vec3 dust = textureLod(galaxy,(sky-.5)*(1.+travel*.14)+.5+drift*3.+.045*eye.xy-.032*wake,level+3.8).rgb;
  float veil = smoothstep(.33,.493,flight)*(1.-smoothstep(.51,.72,flight));
  // Separate pinpoints from the low-frequency dust without lifting empty sky.
  vec3 stars = max(deep - dust, vec3(0.));
  vec3 background = (deep*vec3(1.06,1.13,1.21) + dust*.12 + stars*.62)*(1.-veil*.49);
  vec3 gas = mix(vec3(.12,.28,.61),vec3(.76,.86,1.),smoothstep(.12,.47,dust.b+air.a));
  if (flight>.09 && flight<.51) {
    vec2 detailUV = sky*1.7 + drift*4. + eye.xy*.12 - .068*wake;
    float detail = textureLod(galaxy,detailUV,level+1.).b;
    gas *= .62+2.25*detail;
  }
  background *= behind;
  // The source lies behind nearby dust. Let its light break through
  // moving gaps before resolving the full silhouette.
  vec3 scene = disk+background*(1.-opacity);
  return scene*(1.-air.b*.95)+gas*air.a;
}

// Follow the disk through the shadow. The field contracts in texture
// space, so the original plasma rushes outward without a second render.
void main() {
  vec2 size = resolution;
  vec2 uv = gl_FragCoord.xy/size;
  float fold = smoothstep(.847,.896,flight);
  vec3 arc = vec3(0.);
  float transmission = 1.;
  if (flight>.847) {
    vec2 aspect = vec2(size.x/size.y,1.);
    vec2 p = (uv-.5)*aspect;
    float reach = length(aspect)*.5;
    float radial = length(p)/reach;
    // Grazing light sweeps past one side of the lens. Only the faint
    // scattered light remains after the disk render stops at .896.
    float sweep = smoothstep(.866,.915,flight);
    float edge = radial - (.42 + .78*sweep);
    float incidence = clamp(.45 + dot(p,vec2(-.64,.86))/reach,0.,1.);
    float scatter = exp(-abs(edge)*5.)*incidence;
    arc = vec3(.54,.72,1.)*scatter*.46*smoothstep(.862,.889,flight)
        * (1.-smoothstep(.899,.925,flight));
    if (flight>=.896) {
      color = vec4(arc,1.);
      return;
    }
    // Curve the foreground stream around the center and let the black
    // core overtake it from within. Keep the original UVs at entry.
    float zoom = 1. - fold*(.84-.18*radial);
    vec2 ray = rotation(roll)*p;
    ray.y -= fold*(.22 + .32*ray.x*ray.x);
    uv = .5 + rotation(-roll)*ray*zoom/aspect;
    transmission = 1.-smoothstep(.862+.017*radial,.896,flight);
  }
  vec2 filmUV = (uv*size-origin)/vec2(textureSize(image,0));
  if (light<=0. || any(greaterThan(abs(filmUV-.5),vec2(.5)))) {
    color = skyReady>.5 ? vec4(starlight(uv,size,vec3(0.),0.),1.) : vec4(0.);
    return;
  }
  vec4 raw = textureLod(image,filmUV,0.);
  float lod = log2(max(1.,size.y/640.));
  vec3 glow = textureLod(image,filmUV,lod+2.5).rgb*.11
            + textureLod(image,filmUV,lod+4.6).rgb*.23
            + textureLod(image,filmUV,lod+6.4).rgb*.29;
  if (textureSize(image,0).x!=int(size.x) || textureSize(image,0).y!=int(size.y)) {
    vec2 border = abs(filmUV-.5);
    glow *= 1.-smoothstep(.35,.5,max(border.x,border.y));
  }
  vec3 lit = raw.rgb + glow*(1.-raw.rgb)*vec3(.85,.92,1.);
  float alpha = max(raw.a,max(lit.r,max(lit.g,lit.b)));
  // Resolve the approaching side first. Let the diffuse outer lanes
  // become visible only as the camera moves closer.
  float side = dot((uv-center)*size,vec2(cos(roll),-sin(roll)))/max(1.,radius);
  float crescent = 1.-smoothstep(-1.3,.65,side);
  float brightness = mix(light*light,sqrt(light),crescent);
  lit *= brightness;
  alpha *= brightness;
  if (skyReady > .5) {
    lit = starlight(uv,size,lit,alpha);
    alpha = 1.;
  }
  color = vec4(lit*transmission+arc,max(alpha,fold));
}
