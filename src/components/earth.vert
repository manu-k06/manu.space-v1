#version 300 es
precision highp float;
uniform vec2 size, focus, home;
uniform float travel, seconds, localZoom, solar;
uniform sampler2D kerala, periyar, relief;
flat out float keralaLevel, periyarLevel, slopeLevel, regionalLevel;
const float PI=3.14159265;
out vec2 skyUV;
// Perspective division happens after interpolation across the screen.
out vec3 groundRay;
out vec4 cloudRays;
flat out vec3 atmosphere;
flat out vec4 globeRotation;
flat out float longitude;
flat out float skyGain, approach, radius, farView;
flat out vec2 center, bearing, source;
flat out vec3 sun;
flat out float height, fraction, lightCenter, dawn;

mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}

// Invert the same rotation used for sampling the globe. Keep the centre
// and the texture in sync even while the camera banks across the coast.
vec2 projectHome(float lon, float tilt, float spin) {
  float delta=radians(home.x)-lon;
  float lat=radians(home.y);
  vec3 v=vec3(cos(lat)*sin(delta),sin(lat),cos(lat)*cos(delta));
  v.yz=turn(-tilt)*v.yz;
  return turn(-spin)*v.xy;
}

// Evaluate the camera and the visible solar disk at the three vertices.
// Interpolate sky coordinates and view rays across the full-screen triangle.
void main(){
  vec2 clip=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(clip,0.,1.);
  float aspect=size.x/size.y;
  vec2 p=.5*clip*vec2(aspect,1.);
  float t=min(travel,1.);
  float rise=smoothstep(.205,.81,t);
  approach=smoothstep(.38,1.08,t);
  float retreat=smoothstep(2.08,2.97,travel);
  float wide=smoothstep(.36,.86,retreat);
  float bank=.14-.32*rise+.04*approach+.12*retreat;
  radius=.74+.78*approach;
  center=vec2(min(.46,aspect*.32)*(.45+.55*approach),mix(-.61,.34,rise)-radius);
  float zoom=smoothstep(1.,1.68,travel);
  // All fragments share these angles. Evaluate their sines and cosines
  // at the three triangle vertices instead of once per ground sample.
  float lockOn=smoothstep(1.,1.49,travel);
  float orbitLon=mix(.88,1.38,approach)+.019*sin(seconds*.044);
  float orbitTilt=.49+.17*approach;
  float orbitSpin=.22-.31*approach;
  longitude=mix(orbitLon,radians(home.x),lockOn);
  float tilt=mix(orbitTilt,-radians(home.y),lockOn);
  float spin=orbitSpin*(1.-lockOn);
  globeRotation=vec4(cos(spin),sin(spin),cos(tilt),sin(tilt));

  vec2 pivot=vec2(0.);
  float approachArc=smoothstep(1.02,1.32,travel)*(1.-smoothstep(1.32,1.58,travel));
  if(travel>1.){
    vec2 target=(center+projectHome(orbitLon,orbitTilt,orbitSpin)*radius)*(1.-lockOn);
    radius*=exp2(3.38*zoom+localZoom);
    // Hold the coast slightly to the right during the bank. Both axes
    // settle before the locator, even on very narrow portrait screens.
    pivot=target+focus*vec2(aspect,-1.)+vec2(.105*min(aspect,1.),-.056)*approachArc;
    center=pivot-projectHome(longitude,tilt,spin)*radius;
  }
  // Exponential distance keeps the receding globe legible through the pullback.
  radius*=exp2(-10.8*retreat);

  // Unlike the globe, the four flat map samples have a constant
  // footprint across the frame. Preserve the native mip bias for each.
  float pixelsPerRadian=size.y*radius;
  float localSpan=pixelsPerRadian*radians(.87);
  float reliefWidth=float(max(textureSize(relief,0).x,1));
  keralaLevel=max(0.,log2(float(textureSize(kerala,0).x)/(pixelsPerRadian*radians(12.)))-.48);
  periyarLevel=max(0.,log2(float(max(textureSize(periyar,0).x,1))/localSpan)-.42);
  slopeLevel=max(0.,log2(reliefWidth/localSpan)-.42);
  regionalLevel=max(0.,log2(reliefWidth/(pixelsPerRadian*radians(4.)))-.42);

  // Rotate around the tracked position, not the centre of the planet.
  // Project a tilted view plane onto the globe with a single division.
  float roll=.135*approachArc-.046*smoothstep(1.29,1.44,travel)*(1.-smoothstep(1.44,1.61,travel));
  vec2 ray=turn(roll)*(p-pivot);
  float pitch=.46*approachArc;
  float depth=1.-pitch*ray.y;
  ray.y*=1.+.22*approachArc;
  groundRay=vec3((ray+(pivot-center)*depth)/radius,depth);
  // Ground distance is proportional to inverse radius. Subtract each
  // cloud altitude before projecting so nearby wisps sweep past faster.
  vec2 distanceToCloud=max(vec2(0.),1./radius-1./vec2(34.,104.));
  vec2 spans=min(vec2(.30,.37),distanceToCloud*vec2(.74,1.66));
  cloudRays=(ray*vec2(1.,-2.)).xyxy*spans.xxyy;

  // Two cloud decks pass the lens at different heights. All envelopes
  // are functions of the shot, so scrolling back retraces the passage.
  float haze=smoothstep(1.1,1.35,travel)*(1.-smoothstep(1.37,1.59,travel));
  float high=smoothstep(1.19,1.32,travel)*(1.-smoothstep(1.36,1.46,travel));
  float low=smoothstep(1.28,1.41,travel)*(1.-smoothstep(1.43,1.55,travel));
  atmosphere=vec3(haze,high,low);

  farView=smoothstep(.74,.99,retreat);
  skyUV=turn(bank)*p/(max(1.78,aspect)*.89+1.15-.93*wide)
        *vec2(1.,-1.56)+vec2(.5,.43+.18*rise-.11*wide);
  skyGain=.77-.54*rise+.49*wide;

  bearing=turn(min(.12,aspect*.125)+min(.42,aspect*.29)*rise)*vec2(0.,1.);
  float sunHeight=.087*smoothstep(.45,.77,t)-.055-.11*smoothstep(.77,1.,t);
  source=center+bearing*radius*(1.+sunHeight);
  sun=normalize(vec3(bearing,-1.86+.24*rise+.18*approach));
  sun=normalize(mix(sun,vec3(-.85,.52,.23),smoothstep(.18,.65,retreat)));
  height=sunHeight*radius;
  // Centroid of the uncovered sliver, measured along the solar normal.
  float cut=clamp(height/solar,-1.,1.);
  float chord=sqrt(max(0.,1.-cut*cut));
  float area=clamp(acos(-cut)+cut*chord,0.,PI);
  fraction=area/PI;
  lightCenter=area<.0001 ? 1. : min(1.,(2./3.)*chord*chord*chord/area);
  dawn=smoothstep(-.040,-.008,height);
}
