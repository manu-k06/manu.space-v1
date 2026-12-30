#version 300 es
precision highp float;
uniform sampler2D galaxy;
uniform vec2 resolution, center;
uniform float flight, roll, plunge, radius, seconds;

// Projection, drift and mip selection depend on the camera, never the ray.
flat out vec2 axis, coverage, drift, bankRotation;
flat out float travel, level, skyZoom;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(p,0.,1.);
  axis = center + vec2(-sin(roll),-cos(roll)) * .48 * plunge * radius/resolution;
  travel = smoothstep(0.,.83,flight);
  skyZoom = 1.+.78*travel+plunge*plunge;
  float bank = -.48*(roll+.14)+.104*sin(flight*10.)+.007*sin(seconds*.26);
  bankRotation = vec2(cos(bank),sin(bank));
  drift = .007*vec2(sin(seconds*.18),cos(seconds*.143));

  // Match the panorama's cover crop, including its portrait turn.
  float aspect = resolution.x/resolution.y;
  coverage = vec2(1.,16./9.) / (aspect < .8 ? max(1.,aspect*16./9.) : max(aspect,16./9.));
  float height = float(max(1,textureSize(galaxy,0).y));
  level = max(0.,log2(height*coverage.y/resolution.y)-.55);
}
