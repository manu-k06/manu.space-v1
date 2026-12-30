#version 300 es
precision highp float;
layout(location=0) in vec4 point;
uniform vec3 eye,axis;
uniform vec2 scale;
uniform float height,flight,seconds,exposure;
uniform sampler2D medium;
out vec3 tint;
out float gain;
out vec2 local;
out float trail;

void main() {
  // Tile the volume in depth. Turn each repeat so the same group never
  // flies past twice along an identical trajectory.
  vec3 p = point.xyz;
  float sector = floor((p.z-eye.z)/20.);
  float angle = sector*2.4;
  p.xy = mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xy-eye.xy;
  p.z = mod(p.z-eye.z,20.);
  p.xy += vec2(.032*sin(seconds*.34+point.z),.018*cos(seconds*.23+point.x));
  vec2 ray = p.xy/max(.04,p.z);
  vec2 uv = axis.xy+ray/scale;
  float radial = length(ray);
  float pull = smoothstep(.12,.84,flight);
  float near = 1.-smoothstep(.2,4.,p.z);
  float magnitude = pow(point.w,8.);
  float clear = smoothstep(axis.z*1.14,axis.z*1.7+.035,radial);
  gain = (.16+.98*magnitude+.24*near)*smoothstep(.14,.86,p.z)
    *(1.-smoothstep(4.,9.,p.z))*(1.-smoothstep(.84,.872,flight))
    *mix(.58,1.,smoothstep(.035,.235,flight))*clear;
  if (gain<.006 || any(greaterThan(abs(uv-.5),vec2(.82)))) {
    gl_Position = vec4(3.,3.,0.,1.);
    return;
  }
  vec4 air = textureLod(medium,uv,0.);
  uv += (air.rg*255.-128.)/127.*.082/scale;
  gain *= 1.-air.b*.52;
  tint = mix(vec3(.62,.79,1.),vec3(1.,.9,.8),fract(point.w*321.));

  // Project the distance covered during one exposure into screen pixels.
  // Nearby lights cross the frame faster. At rest the kernel is circular.
  vec2 direction = ray/max(.00001,radial)*sign(exposure+.0000001);
  float shutter = 1. + 1.6*smoothstep(.795,.85,flight);
  float travel = min(.104,abs(exposure)*radial/max(.7,p.z))*(.25+.75*pull)*shutter;
  float diameter = max(5.,(5.+9.*magnitude+near*8.+pull*2.)*height/800.);
  trail = travel*height/diameter;
  vec2 corner = vec2(gl_VertexID%2,gl_VertexID/2)-.5;
  local = vec2(corner.x*(1.+trail)-.5*trail,corner.y);
  vec2 offset = mat2(direction,vec2(-direction.y,direction.x))*local*diameter;
  gl_Position = vec4(uv*2.-1.+2.*offset/(height*scale),0.,1.);
}
