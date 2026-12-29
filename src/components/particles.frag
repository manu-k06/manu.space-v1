#version 300 es
precision highp float;
in vec3 tint;
in float gain;
in vec2 local;
in float trail;
out vec4 color;
void main() {
  vec2 r = local;
  r.x -= clamp(r.x,-trail,0.);
  float d = dot(r,r);
  float psf = exp(-d*142.)+.19*exp(-d*28.);
  float shutter = 1.-.85*clamp(-local.x/(trail+.16),0.,1.)*smoothstep(0.,.4,trail);
  color = vec4(tint*psf*gain*shutter*inversesqrt(1.+trail*1.25),0.);
}
