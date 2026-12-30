// Sample gusts in metres so a wave reaches the canopy, flower beds and
// meadow together. Weather is measured in simulation time, including focus.
export const windGLSL = `
uniform float weather;
float gustAt(vec3 p){
 vec2 shift=p.xz-vec2(2.06,1.33)*weather;
 float wind=.5+.5*sin(dot(shift,vec2(.182,.214))-.27*p.y);
 return .28+.67*wind+.24*sin(dot(shift,vec2(.494,.715))+p.y*.43);
}
`

// A thin two-sided leaf seldom spans more than one shadow texel. Filter
// the four nearest comparisons; masonry and the suit keep the wide PCF.
// Uses Three's unpack, bias, shadow intensity and out-of-map convention.
export const plantShadowGLSL = `
#include <shadowmap_pars_fragment>
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF_SOFT)
float parkPlantShadow(sampler2D surface,vec2 size,float intensity,float bias,float blur,vec4 coord){
  vec3 q=coord.xyz/coord.w;
  q.z+=bias;
  if(any(lessThan(q.xy,vec2(0.))) || any(greaterThan(q,vec3(1.))))return 1.;
  vec2 p=q.xy*size-.5;
  vec2 f=fract(p),stepSize=1./size;
  vec2 base=(floor(p)+.5)*stepSize;
  float a=texture2DCompare(surface,base,q.z);
  float b=texture2DCompare(surface,base+vec2(stepSize.x,0.),q.z);
  float c=texture2DCompare(surface,base+vec2(0.,stepSize.y),q.z);
  float d=texture2DCompare(surface,base+stepSize,q.z);
  return mix(1.,mix(mix(a,b,f.x),mix(c,d,f.x),f.y),intensity);
}
#define getShadow parkPlantShadow
#endif
`
