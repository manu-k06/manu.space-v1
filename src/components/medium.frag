#version 300 es
precision highp float;
precision highp sampler3D;

uniform sampler2D history;
uniform bool hasWake;
uniform sampler3D fog;
uniform vec3 eye,axis;
uniform vec2 scale;
uniform vec4 stroke;
uniform float dt, seconds, flight, strength;
out vec4 field;

vec2 flow(vec2 uv) {
  return (textureLod(history,uv,0.).rg*255.-128.)/127.;
}

// Follow the moving fluid backwards. The two sides of a stroke curl
// in opposite directions and keep carrying the wake after release.
vec2 advect(vec2 uv,vec2 pixel) {
  vec2 q = uv - flow(uv)*dt*.19/scale;
  vec2 v = flow(q)*.6 + .1*(flow(q+pixel.xy)+flow(q-pixel.xy)
                         +flow(q+pixel.yx)+flow(q-pixel.yx));
  v *= exp(-dt*3.1);
  v = sign(v)*max(abs(v)-.004,0.);
  vec2 drag = (stroke.xy-stroke.zw)*scale;
  float speed = length(drag);
  vec2 r = (uv-stroke.zw)*scale;
  r -= drag*clamp(dot(r,drag)/max(.000001,dot(drag,drag)),0.,1.);
  float d = dot(r,r);
  float influence = exp(-d*88.)*strength;
  vec2 tangent = vec2(-r.y,r.x);
  vec2 push = drag/max(.055,speed);
  v += influence*(push*.65 - tangent*dot(tangent,push)*104.
                 + (r*3.5+tangent*.9)*dt*4.);
  return v/max(1.,length(v));
}

// Integrate extinction and in-scattered light across a finite cloud bank.
// Sampling in world space keeps its filaments in place as the eye crosses it.
vec2 cloud(vec2 ray) {
  if (flight <= .09 || flight >= .51) return vec2(0.);
  float depth = 7.6-eye.z;
  float start = max(.04,depth-2.5);
  if (depth+2.5<=start) return vec2(0.);
  float stepSize = (depth+2.5-start)/20.;
  float trans = 1., light = 0.;
  for (int i=0;i<20;i++) {
    float t = start+(float(i)+.5)*stepSize;
    vec3 p = eye + vec3(ray,1.)*t;
    vec3 q = p*vec3(.22,.29,.21)+vec3(.002*seconds,0.,0.);
    q.y += .36*q.x + .08*sin(q.x*7.+seconds*.071);
    float fold = texture(fog,q*.46).r;
    q += .23*fold;
    float n = texture(fog,q).r*.71 + texture(fog,q*3.2).r*.29;
    float density = smoothstep(.425,.66,n+.52*(fold-.5));
    float edge = 1.-smoothstep(.45,2.5,abs(p.z-7.6));
    float opacity = 1.-exp(-density*edge*stepSize*1.24*smoothstep(.04,1.2,t));
    float illumination = .07+1.65*smoothstep(.37,.8,fold)*(1.-.82*density);
    light += trans*opacity*illumination;
    trans *= 1.-opacity;
  }
  return vec2(1.-trans,light)*smoothstep(.09,.32,flight)*(1.-smoothstep(.412,.52,flight));
}

// Successive, world-anchored filaments expand across the frame. Keep the
// view down the central axis clear as the shadow grows.
vec2 filaments(vec2 ray) {
  if (flight<=.32 || flight>=.867) return vec2(0.);
  float radius = length(ray);
  float clear = smoothstep(axis.z*1.18+.04,axis.z*1.65+.31,radius);
  // Foreground wisps drift across the distant source, then pass the eye.
  clear = mix(.64+.36*clear,clear,smoothstep(.38,.545,flight));
  // The expanding shadow masks the entire column, including scattered light.
  if (clear == 0.) return vec2(0.);
  float weight = smoothstep(.32,.48,flight)*(1.-smoothstep(.827,.867,flight));
  float trans = 1., light = 0.;
  const float spacing = .65;
  float first = floor(eye.z/spacing)+1.;
  for (int i=0;i<12;i++) {
    float z = (first+float(i))*spacing;
    float t = z-eye.z;
    vec2 p = eye.xy+ray*t;
    vec3 q = vec3(p*.126,z*.032);
    q.y += .055*sin(q.x*12.+z*.6)+.002*seconds;
    float fold = texture(fog,q).r;
    q.xy += .15*fold;
    float n = texture(fog,q*2.1).r*.68+texture(fog,q*5.6).r*.32;
    float density = smoothstep(.43,.74,n+.69*(fold-.5));
    float opacity = density*smoothstep(.38,1.75,t)*(1.-smoothstep(4.,7.8,t))*.36;
    float scattering = .08+1.6*smoothstep(.44,.75,fold)*(1.-.67*density);
    light += trans*scattering*opacity;
    trans *= 1.-opacity;
  }
  return vec2(1.-trans,light)*clear*weight;
}

void main() {
  vec2 size = vec2(textureSize(history,0));
  vec2 uv = gl_FragCoord.xy/size;
  // Touch scrolling never injects velocity. The history remains neutral
  // until the first pointer stroke, so all six history reads are redundant.
  vec2 v = hasWake ? advect(uv,vec2(1./size.x,0.)) : vec2(0.);
  vec2 ray = (uv-axis.xy)*scale - v*.068;
  field = vec4((128.+127.*v)/255.,.89*cloud(ray)+.86*filaments(ray));
}
