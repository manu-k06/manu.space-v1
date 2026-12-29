#version 300 es
precision highp float;
uniform vec2 size, focus, home;
uniform float travel, seconds, localZoom, solar;
const float PI=3.14159265;
out vec2 skyUV;
flat out float skyGain, approach, radius, farView;
flat out vec2 center, bearing, source;
flat out vec3 sun;
flat out float height, fraction, lightCenter, dawn;

mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}

// Inverse of the surface rotation. Track the same geographic point even
// while the camera banks and the apparent radius grows exponentially.
vec2 projectHome(float approach,float lockOn){
  float delta=(radians(home.x)-mix(.88,1.38,approach)-.019*sin(seconds*.044))*(1.-lockOn);
  float lat=radians(home.y);
  vec3 v=vec3(cos(lat)*sin(delta),sin(lat),cos(lat)*cos(delta));
  v.yz=turn(-mix(.49+.17*approach,-lat,lockOn))*v.yz;
  return turn(-mix(.22-.31*approach,0.,lockOn))*v.xy;
}

// Evaluate the camera and the visible solar disk at the three vertices.
// Only the star coordinates vary across this full-screen triangle.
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
  if(travel>1.){
    float lockOn=smoothstep(1.,1.49,travel);
    vec2 target=(center+projectHome(approach,0.)*radius)*(1.-lockOn);
    radius*=exp2(3.38*zoom+localZoom);
    center=target+focus*vec2(aspect,-1.)-projectHome(approach,lockOn)*radius;
  }
  // Exponential distance keeps the receding globe legible through the pullback.
  radius*=exp2(-10.8*retreat);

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
