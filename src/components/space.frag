#version 300 es
precision highp float;

uniform sampler2D image;
uniform sampler2D galaxy;
uniform sampler2D plasmaMap;
uniform sampler2D medium;
uniform float light;
uniform float gravity;
uniform vec2 resolution, origin;
uniform vec3 eye;
uniform sampler2D bending;
uniform float radius;
uniform vec2 center;
uniform float roll;
uniform float plunge;
uniform float flight;
uniform float seconds;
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
  vec2 aspect = vec2(size.x/size.y,1.);
  vec2 axis = center + vec2(-sin(roll),-cos(roll)) * .48 * plunge * radius/size;
  vec2 ray = (uv-axis)*aspect;
  float distance = max(length(ray),.00001);
  vec4 air = textureLod(medium,uv,0.);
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
  float bank = -.48*(roll+.14)+.104*sin(flight*10.)+.007*sin(seconds*.26);
  float travel = smoothstep(0.,.83,flight);
  sky = rotation(bank)*sky/(1.+.78*travel+plunge*plunge);
  sky += vec2(.053*travel,-.04*travel);
  // Match the opening panorama's cover crop, including its portrait turn.
  vec2 coverage = vec2(1.,16./9.)/max(aspect.x,16./9.);
  if (aspect.x < .8) {
    sky = vec2(-sky.y,sky.x);
    coverage = vec2(1.,16./9.)/max(1.,aspect.x*16./9.);
  }
  sky = sky*coverage*vec2(1.,-1.)+.5;

  // Keep a coherent star field while the nearer dust moves at a
  // slightly different angular speed. Mip filtering limits shimmer.
  vec2 drift = .007*vec2(sin(seconds*.18),cos(seconds*.143));
  float level = max(0.,log2(float(textureSize(galaxy,0).y)*coverage.y/size.y)-.55);
  vec3 deep = textureLod(galaxy,sky+drift,level+2.2*rim).rgb;
  vec3 dust = textureLod(galaxy,(sky-.5)*(1.+travel*.14)+.5+drift*3.+.045*eye.xy-.032*wake,level+3.8).rgb;
  float veil = smoothstep(.33,.493,flight)*(1.-smoothstep(.51,.72,flight));
  vec3 background = (deep*.93+dust*.26)*(1.-veil*.63);
  vec3 gas = mix(vec3(.16,.26,.49),vec3(.72,.76,.94),smoothstep(.12,.47,dust.b+air.a));
  if (flight>.09 && flight<.51) {
    vec2 detailUV = sky*1.7 + drift*4. + eye.xy*.12 - .068*wake;
    float detail = textureLod(galaxy,detailUV,level+1.).b;
    gas *= .68+1.55*detail;
  }
  background *= behind;
  // The source lies behind nearby dust. Let its light break through
  // moving gaps before resolving the full silhouette.
  vec3 scene = disk+background*(1.-opacity);
  return scene*(1.-air.b*.95)+gas*air.a;
}

// Last visible arc of the disk. Work in camera-height units so the
// filament retains its thickness in both landscape and portrait crops.
vec3 horizon(vec2 p, float pixel, float aspect) {
  float fall = smoothstep(.854,.925,flight);
  float end = smoothstep(.897,.925,flight);
  float opening = 1.-end;
  float span = mix(.76*aspect+.25,.012,1.-opening*opening);
  float u = p.x/span;
  float width = max(.58*pixel,.033*pow(1.-fall,2.2));
  float y = p.y/width;
  float rim = exp(-u*u*1.8);
  float d = abs(p.y);
  // Broadband scatter survives a fraction longer than the sharp core.
  vec3 haze = vec3(.29,.48,.94)*(.30*exp(-d/(.024+width*2.))
           + .11*exp(-d/.12))*rim;
  if (abs(y)>14. || abs(u)>2.8) return haze*opening;
  vec2 coord = vec2(.18*u-.05*seconds-fall*.23,.5+atan(y*.38)*.28);
  float lanes = textureLod(plasmaMap,coord,1.+3.*fall).r;
  vec3 split = vec3(.24,0.,-.24)*sin(fall*3.14159);
  vec3 core = exp(-abs(vec3(y)+split)*1.45);
  vec3 corona = vec3(.32,.54,1.)*exp(-abs(y)*.34);
  vec3 hot = (core*vec3(1.,.97,.92)+corona*.54)*(.43+lanes*1.65);
  return haze*opening+hot*rim*(1.-smoothstep(.91,.925,flight));
}

void main() {
  vec2 size = resolution;
  vec2 uv = gl_FragCoord.xy/size;
  float fold = smoothstep(.847,.896,flight);
  vec3 arc = vec3(0.);
  float transmission = 1.;
  if (flight>.847) {
    vec2 aspect = vec2(size.x/size.y,1.);
    float turn = mix(roll,.023,fold);
    vec2 p = rotation(turn)*((uv-.5)*aspect);
    // Follow the tilted equator into the shadow, straighten the last arc.
    float bend = .21*sin(3.14159*fold)*p.x*p.x;
    p.y += bend + .48*plunge*radius/size.y*(1.-fold);
    if (flight>.857) arc = horizon(p,1./size.y,aspect.x)*smoothstep(.857,.893,flight);
    if (flight>=.896) {
      color = vec4(arc,1.);
      return;
    }
    float aperture = mix(1.,.012,fold*fold);
    p.y /= aperture;
    // Undo the source disk's original roll and offset. Rotating back
    // by the output angle would split the filament from the equator.
    p.y -= .48*plunge*radius/size.y;
    p.x *= 1.-.24*fold;
    vec2 rawUV = rotation(-roll)*p/aspect+.5;
    float boundary = max(abs(rawUV.x-.5),abs(rawUV.y-.5));
    float feather = min(.155,fold*.62);
    transmission = (1.-smoothstep(.868,.896,flight))*
      (1.-smoothstep(.5-feather,.5001,boundary));
    uv = rawUV;
    if (transmission<.001) {
      color = vec4(arc,1.);
      return;
    }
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
