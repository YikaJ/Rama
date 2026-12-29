// Resample scene colour before the HUD, once, at the presentation density.
// Group the central Catmull-Rom pair on each axis into a linear fetch. Drop
// the four tiny corner weights, renormalise, and bound negative lobes in HDR.
// Neither depth nor masks go through this colour reconstruction.
export const resolveGLSL = `
uniform bool gmUpscale;
vec4 gmResolve(sampler2D image, vec2 uv, vec2 texel) {
  if (!gmUpscale) return textureLod(image, uv, 0.);
  vec2 p = uv / texel - .5;
  vec2 f = fract(p);
  vec2 a = 1. - f;
  vec2 w0 = -.5 * f * a * a;
  vec2 w3 = -.5 * a * f * f;
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f));
  vec2 mid = 1. - w0 - w3;
  vec2 base = (floor(p) + .5) * texel;
  vec2 center = base + texel * w2 / mid;
  vec4 c = textureLod(image, center, 0.);
  vec4 left = textureLod(image, vec2(base.x - texel.x, center.y), 0.);
  vec4 right = textureLod(image, vec2(base.x + 2. * texel.x, center.y), 0.);
  vec4 down = textureLod(image, vec2(center.x, base.y - texel.y), 0.);
  vec4 up = textureLod(image, vec2(center.x, base.y + 2. * texel.y), 0.);
  vec4 delta = ((left-c)*w0.x + (right-c)*w3.x)*mid.y
             + ((down-c)*w0.y + (up-c)*w3.y)*mid.x;
  vec4 limit = min(.28 * c + .002, vec4(.12));
  return c + clamp(delta / (mid.x + mid.y - mid.x * mid.y), -limit, limit);
}
`

// The same five taps for the optional WebGPU bridge. Only the used WebGL
// rectangle crosses APIs. A native frame takes a single exact fetch.
export const resolveWGSL = `
 @group(0) @binding(0) var src: texture_2d<f32>;
 @group(0) @binding(1) var bilinear: sampler;
 struct Projected { @builtin(position) p: vec4f, @location(0) uv: vec2f }
 @vertex fn vertex(@builtin(vertex_index) i:u32) -> Projected {
   var pts=array<vec2f,3>(vec2f(-1.,-1.),vec2f(-1.,3.),vec2f(3.,-1.));
   return Projected(vec4f(pts[i],0.,1.),pts[i]*vec2f(.5,-.5)+.5);
 }
 fn tap(uv:vec2f) -> vec3f { return textureSampleLevel(src,bilinear,uv,0.).rgb; }
 fn resolve(frag:Projected) -> vec3f {
   let size=vec2f(textureDimensions(src));
   let uv=frag.uv;
   if(all(abs(uv*size-frag.p.xy)<vec2f(.002))) {
     return textureLoad(src,vec2i(frag.p.xy),0).rgb;
   }
   let p=uv*size-.5;
   let f=fract(p);
   let a=1.-f;
   let w0=-.5*f*a*a;
   let w3=-.5*a*f*f;
   let mid=1.-w0-w3;
   let w2=f*(.5+f*(2.-1.5*f));
   let base=floor(p)+.5;
   let center=base+w2/mid;
   let c=tap(center/size);
   let dx=(tap(vec2f(base.x-1.,center.y)/size)-c)*w0.x+(tap(vec2f(base.x+2.,center.y)/size)-c)*w3.x;
   let dy=(tap(vec2f(center.x,base.y-1.)/size)-c)*w0.y+(tap(vec2f(center.x,base.y+2.)/size)-c)*w3.y;
   let delta=(dx*mid.y+dy*mid.x)/(mid.x+mid.y-mid.x*mid.y);
   let bound=min(.28*c+.002,vec3f(.12));
   return clamp(c+clamp(delta,-bound,bound),vec3f(0.),vec3f(1.));
 }
`
