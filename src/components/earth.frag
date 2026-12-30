#version 300 es
precision highp float;
uniform vec2 size;
uniform float travel,seconds;
uniform sampler2D dayMap,nightMap,clouds,stars,kerala;
uniform sampler2D terrain,cities,periyar,relief;
uniform float reliefMix;
uniform float localZoom;
uniform float detailMix;
uniform vec2 home;
uniform float solar;
in vec2 skyUV;
in vec3 groundRay;
in vec4 cloudRays;
flat in float keralaLevel, periyarLevel, slopeLevel, regionalLevel;
flat in vec3 atmosphere;
flat in vec4 globeRotation;
flat in float longitude;
flat in float skyGain, approach, radius, farView;
flat in vec2 center, bearing, source;
flat in vec3 sun;
flat in float height, fraction, lightCenter, dawn;
out vec4 color;
const float PI=3.14159265;
mat2 turn(vec2 cs){return mat2(cs.x,cs.y,-cs.y,cs.x);}

// Equirectangular NASA tiles. Blend inside the geographic boundary, well
// before mip filters can pick up the opposite side of a regional texture.
float coverage(vec2 uv) {
  vec2 edge = min(uv, 1. - uv);
  return detailMix * smoothstep(.01, .105, min(edge.x, edge.y));
}

float mapLevel(sampler2D map, float span, float footprint) {
  return max(0., log2(float(textureSize(map, 0).x) / (span * footprint)) - .42);
}

vec3 nightSide(vec2 uv, vec2 location, float footprint, float cloud) {
  vec2 tile = (location - vec2(36., 54.)) / vec2(80., -60.);
  float weight = coverage(tile);
  vec3 result = vec3(0.);
  if (weight < 1.) {
    float lod = mapLevel(nightMap, 2.*PI, footprint);
    vec3 city = textureLod(nightMap, uv, lod).rgb;
    float glow = textureLod(nightMap, uv, lod + 2.4).r;
    float lamps = max(0., city.r-.067)*1.65 + max(0., glow-.065)*.89;
    result = city*vec3(.5,.67,1.14) + lamps*vec3(1.45,.99,.51);
  }
  if (weight > 0.) {
    float lod = mapLevel(cities, radians(80.), footprint);
    vec3 city = textureLod(cities, tile, lod).rgb;
    vec3 soft = textureLod(cities, tile, lod + 1.5).rgb;
    float glow = textureLod(cities, tile, lod + 3.6).r;
    vec3 detail = max(city*.68, city + .52*(city-soft));
    vec3 lamps = detail*vec3(1.04,.95,.94) + max(glow-.055,0.)*vec3(.32,.19,.075);
    result = mix(result, lamps, weight);
  }
  return result*(1.-.58*cloud) + vec3(.026,.055,.105)*cloud;
}

vec3 daySide(vec2 uv, vec2 location, float footprint, vec3 n, vec3 sun, float cloud, vec2 cuv, float cloudLod) {
  vec2 tile = (location - vec2(10.,70.)) / vec2(120.,-80.);
  float weight = coverage(tile);
  vec3 land = vec3(0.);
  if (weight < 1.) land = textureLod(dayMap, uv, mapLevel(dayMap, 2.*PI, footprint)).rgb;
  if (weight > 0.) {
    float lod = mapLevel(terrain, radians(120.), footprint);
    vec3 relief = textureLod(terrain, tile, lod).rgb;
    land = mix(land, relief, weight);
  }
  float water = smoothstep(.027,.10,land.b-land.r);
  float spec = pow(max(0., dot(n,normalize(sun+vec3(0,0,1)))),120.);
  vec3 base = mix(land*vec3(.94,.97,1.),vec3(.025,.135,.32),water*.82);
  float shadow = textureLod(clouds,cuv+vec2(-.0008,-.0009),cloudLod+.45).r;
  base *= 1.-shadow*.56;
  base += .5*water*spec*vec3(1.,.85,.61);
  return mix(base,vec3(.98,.99,1.),cloud*.95);
}

// The Sentinel-2 mosaic is north-up, centred on the locator. VIIRS supplies
// the broad light field. Reflectance supplies fine structure at twilight.
vec3 twilight(vec2 uv, vec3 radiance) {
  vec3 albedo = textureLod(periyar, uv, periyarLevel).rgb;
  vec3 neighbourhood = textureLod(periyar, uv, periyarLevel+1.65).rgb;
  float slope = 0.;
  if (reliefMix > 0.) {
    slope = textureLod(relief, uv, slopeLevel).b - .5;
  }
  float micro = dot(albedo-neighbourhood, vec3(.5,.4,.1));
  float water = smoothstep(.012,.073,albedo.b-albedo.r);
  float developed = smoothstep(.17,.51,albedo.r+.56*micro) * (1.-water);
  float energy = smoothstep(.055,.85,radiance.r);
  vec3 ground = albedo*vec3(.53,.70,.95) + vec3(.003,.018,.052);
  ground += vec3(.37,.55,.71)*micro;
  ground *= 1. + slope * reliefMix * .81 * (1. - developed);
  ground = mix(ground,vec3(.008,.074,.135)+albedo*.14,water*.81);
  vec3 lights = vec3(1.,.62,.29)*energy*developed*(.31+developed*.39);
  lights += radiance*vec3(.118,.078,.046)*(1.-water);
  return max(ground,vec3(0.)) + lights;
}

// Mapzen terrain between the 12-degree VIIRS image and the local
// Sentinel mosaic. Both crops share the same geographic origin.
vec3 regional(vec2 uv, float radius, vec3 detail, vec3 halo) {
  vec2 reliefData = textureLod(relief, uv, regionalLevel).rg;
  float land = smoothstep(.07, .24, reliefData.r);
  float elevation = max(0., reliefData.r - .29);
  vec3 hills = vec3(.055,.108,.135) + elevation * vec3(.07,.096,.13);
  hills *= 1. + (reliefData.g - .5) * 1.25;
  vec3 ground = mix(vec3(.009,.037,.069), hills, land);
  vec3 city = detail * vec3(.78,.59,.39) + halo * vec3(.19,.12,.075);
  // Reduce the coarse VIIRS glow as the field of view narrows.
  float exposure = mix(.84, .26, smoothstep(22., 78., radius));
  return ground + city * mix(.18, exposure, land);
}

vec3 surface(vec3 n,vec3 sun,float approach,float radius) {
  vec3 g=n;
  g.xy=turn(globeRotation.xy)*g.xy;
  g.yz=turn(globeRotation.zw)*g.yz;
  vec2 geo=vec2(atan(g.x,g.z)+longitude,asin(clamp(g.y,-1.,1.)));
  vec2 uv=.5+geo/vec2(2.*PI,-PI);
  // NASA Black Marble, 12 degrees square. Feather before the texture boundary.
  vec2 offset=(degrees(geo)-home)/vec2(12.,-12.);
  float local=(1.-smoothstep(2.2,2.42,travel))*smoothstep(1.12,1.39,travel)*(1.-smoothstep(.35,.495,max(abs(offset.x),abs(offset.y))));
  vec3 lights=vec3(0.);
  if(local>0.){
    vec2 coord=.5+offset;
    vec3 detail=textureLod(kerala,coord,keralaLevel).rgb;
    vec2 tile = offset * (vec2(12.) / vec2(.87,.58));
    // Fade before any edge of the satellite crop reaches full contrast.
    // Drive exposure by angular scale so the pullback retraces the descent.
    float amount = smoothstep(22., 81., radius) * (1.-smoothstep(.27,.49,length(tile)));
    if (localZoom > 0. && amount >= 1. && local >= 1.) {
      return twilight(.5+tile, detail);
    }
    vec2 region = offset * 3.;
    float weight = localZoom > 0. ? reliefMix * smoothstep(6., 27., radius)
      * (1.-smoothstep(.35,.49,length(region))) : 0.;
    vec3 halo=textureLod(kerala,coord,keralaLevel+4.1).rgb;
    // Once the relief crop fills the view, only the halo and radiance
    // contribute. Skip the extra trilinear sample used for sharpening.
    if (weight < 1.) {
      vec3 soft=textureLod(kerala,coord,keralaLevel+1.45).rgb;
      vec3 sharp=detail+.48*(detail-soft);
      lights=max(sharp,detail*.62)*vec3(.93,.89,.95)+halo*vec3(.12,.089,.041);
      lights+=vec3(.001,.009,.025);
    }
    if (weight > 0.) lights = mix(lights, regional(.5+region, radius, detail, halo), weight);
    if (localZoom > 0. && amount > 0.) lights = mix(lights, twilight(.5+tile,detail), amount);
    if(local>=1.) return lights;
  }
  float footprint = size.y*radius*max(.085,n.z);
  float cosine = dot(n,sun);
  float light = smoothstep(-.095,.14,cosine);
  vec2 location = degrees(geo);
  vec2 cuv = uv + vec2(.006*sin(seconds*.023)+.003*approach,0.);
  float cloudLod = mapLevel(clouds, 2.*PI, footprint);
  float cloud = textureLod(clouds, cuv, cloudLod).r;
  // A second frequency breaks up the soft edges near the terminator.
  float wisps = textureLod(clouds, cuv*vec2(5.,3.)+vec2(.13,.04), cloudLod+1.6).r;
  cloud = clamp(cloud*(.64+.85*wisps),0.,1.);
  vec3 lit = vec3(0.);
  if (light > 0.) {
    vec3 day = daySide(uv, location, footprint, n, sun, cloud, cuv, cloudLod);
    lit = day*(vec3(.18,.23,.29)*light + sqrt(max(0.,cosine))*vec3(1.15,1.1,1.06));
  }
  if (light < 1.) lit += nightSide(uv,location,footprint,cloud)*(1.-light);
  lit += vec3(1.,.48,.21)*exp(-abs(cosine)*16.)*(.053+.49*cloud);
  float scatter = pow(1.-n.z,3.);
  return mix(mix(lit,vec3(.21,.51,.93),scatter*(.16+.64*light)),lights,local);
}

// Integrate the exposed portion of a disk at the local horizon. Its centroid
// follows the thin crescent instead of shining through the planet's shadow.
vec3 sunrise(vec3 scene,vec2 delta,vec2 normal,float altitude,float pixel){
  float power=sqrt(fraction);
  vec2 tangent=vec2(normal.y,-normal.x);
  vec2 lens=delta-normal*(solar*lightCenter);
  float r=length(lens);
  float along=dot(delta,tangent);

  // Expose for the bright limb. Work in approximate linear light until
  // the final shoulder, keeping a little colour in the brightest fringes.
  float sky=smoothstep(-pixel,pixel,altitude);
  float adaptation=1./(1.+power*mix(.68,3.8,sky));
  vec3 hdr=scene*scene*adaptation;
  float path=exp(-abs(altitude)*94.);
  float arc=exp(-abs(along)*6.5);
  float scatter=exp(-abs(altitude)*55.-abs(along)*13.);
  hdr+=vec3(1.,.67,.37)*power*scatter*3.3;
  vec3 air=mix(vec3(.17,.41,1.),vec3(1.,.46,.13),path);
  hdr+=air*arc*dawn*(2.4*path+.24*exp(-abs(altitude)*24.));

  if(fraction>0.){
    // Foreshorten the bloom perpendicular to the sliver at first light.
    // A sum of analytic point-spread profiles avoids full-screen blur passes.
    float stretch=mix(3.8,1.22,power);
    float axial=dot(lens,normal)*stretch;
    float u2=(along*along+axial*axial)/(solar*solar);
    float core=exp(-u2*1.17);
    float halo=1./(1.+u2*.19);
    vec3 tint=mix(vec3(1.,.51,.19),vec3(1.,.79,.53),smoothstep(-solar,.043,height));
    hdr+=tint*(power*stretch*6.5*core+fraction*2.95*halo*halo);
    hdr+=vec3(.42,.62,1.)*power*.15*exp(-r*8.);
    if(r<.49){
      float disk=1.-smoothstep(solar-pixel,solar+pixel,length(delta));
      float mu=sqrt(max(0.,1.-dot(delta,delta)/(solar*solar)));
      vec3 transmission=exp(-vec3(.31,.93,2.45)*path);
      hdr+=sky*disk*transmission*(14.+18.*mu);

      // Weak diffraction from the aperture and horizontal lens scatter.
      float angle=atan(lens.y,lens.x+.000001);
      float blade=abs(cos(angle*5.+.39));
      float spike=pow(blade,55.)*(.64+.36*sin(angle*17.))
                  +.35*pow(abs(cos(angle*8.+1.1)),25.);
      float streak=exp(-abs(lens.y)*240.-abs(lens.x)*5.)
                   +.33*exp(-abs(lens.y)*68.-abs(lens.x)*8.);
      float fade=1.-smoothstep(.31,.49,r);
      hdr+=power*fade*(tint*spike*exp(-r*23.)*.4+vec3(.32,.49,.82)*streak*.36);
    }
  }
  // Compress only highlights. Shadows keep their original black level.
  vec3 hot=max(hdr-.44,vec3(0.));
  return sqrt(min(hdr,vec3(.44))+.56*(1.-exp(-hot/.56)));
}

// Reuse the orbital cloud field at two scales. The nearer deck expands
// faster, while the lower one casts a displaced shadow onto the terrain.
vec3 descentAir(vec3 ground, vec2 p) {
  if (atmosphere.x <= 0.) return ground;
  vec4 uv=vec4(.664,.37,.769,.465)+cloudRays/groundRay.z;
  vec2 upper=uv.xy, lower=uv.zw;
  float cirrus=textureLod(clouds,upper,0.).r;
  float mist=textureLod(clouds,lower,0.).r;
  float shadow=textureLod(clouds,lower+vec2(-.004,.007),.9).r;
  float gap=smoothstep(.065,.43,length(p));
  float high=smoothstep(.29,.84,cirrus)*atmosphere.y;
  float low=smoothstep(.31,.87,mist)*atmosphere.z;
  float veil=(.38*high+.48*low)*mix(.22,1.,gap);
  float haze=atmosphere.x*(.072+.066*p.y);
  vec3 transmitted=ground*(1.-.21*atmosphere.z*gap*smoothstep(.25,.82,shadow));
  vec3 air=mix(transmitted,vec3(.19,.32,.50),haze);
  return mix(air,vec3(.54,.63,.76)+ground*.24,veil);
}

void main(){
  float aspect=size.x/size.y;
  vec2 p=(gl_FragCoord.xy-.5*size)/size.y;
  vec3 rgb=vec3(0.);
  vec2 q=groundRay.xy/groundRay.z;
  float radial=length(q);
  float distanceToEdge=radial-1.;
  float aa=1./(size.y*radius);
  float vignette=1.-.32*dot(p/vec2(aspect,1.),p/vec2(aspect,1.));
  if (distanceToEdge > -aa) {
    rgb=textureLod(stars,skyUV,0.).rgb*skyGain+vec3(.002,.004,.011);
  }
  if (distanceToEdge < aa) {
    vec3 n=vec3(q,sqrt(max(0.,1.-dot(q,q))));
    vec3 ground=descentAir(surface(n,sun,approach,radius),p);
    // Far from the limb no sky, solar disk or atmospheric rim contributes.
    if (travel >= 1. && travel <= 2.4 && radial < .54) {
      color=vec4(ground*vignette,1.);
      return;
    }
    rgb=mix(ground,rgb,smoothstep(-aa,aa,distanceToEdge));
  }
  float facing=max(0.,dot(q,bearing)/max(radial,.00001));
  float squared=facing*facing;
  float skyLight=.08+.92*squared*squared;
  // Broad Rayleigh falloff with a thinner bright band at grazing angles.
  float d=abs(distanceToEdge);
  float outside=step(0.,distanceToEdge);
  rgb+=skyLight*(vec3(.047,.26,.76)*exp(-d*mix(32.,72.,outside))
       +vec3(.48,.77,1.)*exp(-d*310.)+vec3(.025,.09,.23)*exp(-d*12.));
  // Keep a faint point of scattered light after the planet shrinks.
  if(farView>0.){
    float range=length(p-center);
    rgb+=farView*vec3(.21,.49,.98)*(.53*exp(-range*78.)+.095*exp(-range*17.));
  }
  if(height>-.040 && travel<1.){
    vec3 lit=sunrise(rgb,p-source,bearing,distanceToEdge*radius,1./size.y);
    rgb=mix(rgb,lit,dawn);
  }
  rgb*=vignette;
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  color=vec4(rgb+(grain-.5)/255.,1.);
}
