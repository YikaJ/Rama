import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { hdrPanel } from './display'
import { resolveGLSL } from '../rendering/resolve'
import { filmAmount, filmColor, lensLight } from './filmColor'
import type { Uniforms } from './surfaces'
import type { Quality } from '../quality'

const vertexShader = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
const common = `
varying vec2 v;
uniform sampler2D src,z,light,reading,air;
uniform float dt,t,hold,first,extended,lens,roomGain,manualEV,scan;
uniform vec2 texel,planes;
uniform mat4 reconstruct,oldProjection;
float range(vec2 xy){
  return planes.x*planes.y/mix(planes.y,planes.x,texture2D(z,xy).r);
}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 unproject(vec2 xy,float depth){
 vec4 p=reconstruct*vec4(xy*2.-1.,depth*2.-1.,1.);
 return p.xyz/p.w;
}`

// Log-average metering excludes the corners of the fisheye. Both the
// measurement and the temporal filter live on the GPU, in log2 stops.
const meter =
  common +
  `
void main(){
 float sum=0.,weights=0.;
 for(int j=0;j<6;j++)for(int i=0;i<10;i++){
   vec2 q=(vec2(float(i),float(j))+.5)/vec2(10.,6.);
   float k=1.16-.96*dot(q-.5,q-.5);
   float l=luminance(textureLod(src,q,5.).rgb);
   sum+=k*log2(clamp(l,.004,2.2));
   weights+=k;
 }
 float target=clamp(log2(.135)-sum/weights,-1.52,2.35);
 float old=texture2D(reading,vec2(.5)).r*8.-4.;
 float tau=target<old?5.3:1.44;
 float value=first>.5?target:mix(old,target,(1.-exp(-tau*dt))*(1.-hold));
 gl_FragColor=vec4(vec3((value+4.)*.125),1.);
}`

// Integrate single scattering only between the eye and the first visible
// surface. Shadow rays reuse the static depth map and live lamp visibility.
const scattering =
  common +
  `
 uniform vec3 eyeWorld;
 uniform sampler2D solarDepth,beamDepth;
uniform vec3 solarDir,solarPower,beamOrigin,beamAim;
uniform mat4 solarVP,beamVP,toSite;
uniform float lamp;
void main(){
 vec3 eye=(toSite*vec4(eyeWorld,1.)).xyz;
 vec3 hit=(toSite*vec4(unproject(v,texture2D(z,v).r),1.)).xyz;
 vec3 delta=hit-eye;
 float lengthRay=min(length(delta),33.);
 vec3 ray=normalize(delta);
 float forward=max(0.,dot(ray,solarDir));
 float phase=.33+pow(forward,5.)*1.92;
 float offset=hash(gl_FragCoord.xy);
 vec3 fog=vec3(0.);
 float path=0.;
 for(int i=0;i<STEPS;i++){
    float s=lengthRay*(float(i)+offset)/float(STEPS);
    vec3 p=eye+ray*s;
    if(abs(p.x)>9.54||p.z< -9.64||p.z>12.64||p.y<0.||p.y>8.69)continue;
    if(p.z>7.3&&abs(p.x)>3.17)continue;
    vec3 sc=.5+.5*(solarVP*vec4(p,1.)).xyz;
    float lit=step(sc.z,texture2D(solarDepth,sc.xy).r);
    float envelope=smoothstep(.0,2.5,s)*exp(-s*.031);
    vec3 scatter=solarPower*.00345*phase*lit;
    if(lamp>0.){
      vec3 d=p-beamOrigin;
      vec4 h=beamVP*vec4(p,1.);
      vec3 tc=h.xyz/h.w*.5+.5;
      if(h.w>0.&&max(abs(tc.x-.5),abs(tc.y-.5))<.5){
        float bright=pow(max(.0,dot(beamAim,normalize(d))),45.);
        scatter+=vec3(.09,.125,.163)*bright*step(tc.z,texture2D(beamDepth,tc.xy).r)/(1.4+dot(d,d));
      }
    }
    fog+=scatter*envelope;
    path+=1.;
 }
 gl_FragColor=vec4(fog*(lengthRay/float(STEPS)),path*(lengthRay/float(STEPS))*.0074)*roomGain;
}`
// Filmic shoulder with a low, cool toe. Barrel distortion, chromatic
// offsets, veiling glare and short exposure trails all use the same ray.
const develop =
  common +
  `
${filmColor}
${lensLight}
${resolveGLSL}
uniform vec3 eyeWorld;
uniform vec3 solarWorld, airLight;
uniform float skyEV;
uniform vec4 cabin;
uniform vec3 alongRail;
// The glazing does not write depth. Reconstruct each hit in the moving
// carriage frame, rejecting passengers, handrails and even crossing mullions
// at every tap. A window is still a window after turning the camera.
bool outsideCar(vec3 hit) {
  vec3 local = hit-cabin.xyz;
  return abs(local.z)>1.86 || abs(local.x)>35.1 || local.y>3.25 || local.y< -1.49;
}
vec3 windowExposure(vec2 uv,vec3 base,float dist){
  vec2 axis=alongRail.xy-(uv*2.-1.)*alongRail.z;
  // Bound exposure for very near objects. The cylindrical skyline has
  // its own depth range and moves more slowly than the service road.
  float parallax=mix(.22,1.,1.-smoothstep(15.,240.,dist));
  vec2 delta=axis/max(length(axis),1.)*cabin.w*parallax;
  float width=length(delta/texel);
  if(width<.85)return base;
  vec3 sum=base;
  float count=1.;
  float mip=clamp(log2(width/14.),0.,1.6);
  for (int j=1;j<=16;j++){
    float x=(float(j)-8.6)/16.;
    vec2 q=uv+delta*x;
    if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))) continue;
    float zHit=texture2D(z,q).r;
    if(!outsideCar(unproject(q,zHit))) continue;
    float weight=1.-x*x*1.98;
    sum+=textureLod(src,q,mip).rgb*weight;
    count+=weight;
  }
  return mix(base,sum/count,smoothstep(.85,6.,width));
}
float contact(vec2 p,vec2 shift,float center,float span){
 float h1=center-range(p+shift),h2=center-range(p-shift);
 float curve=abs(h1+h2);
 float h=max(h1,h2);
 return smoothstep(span*.032,span*.28,h)*(1.-smoothstep(span,span*3.,h))*smoothstep(.03,.56,curve/(.00001+abs(h1-h2)));
}
void main(){
 vec2 q=v-.5,r=q*2.;
 float d=dot(r,r);
 // Map onto a wide-angle action lens with a slightly cropped sensor.
 vec2 uv=.5+q*(1.+lens*(.055*d-.109));
 float z0=texture2D(z,uv).r;
 vec3 scene=gmResolve(src,uv,texel).rgb;
 vec3 col=scene;
 float l=luminance(scene);
 vec2 px=texel*.79;
 vec3 top=texture2D(src,uv+vec2(.0,px.y)).rgb;
 vec3 bottom=texture2D(src,uv-vec2(.0,px.y)).rgb;
 vec3 left=texture2D(src,uv-vec2(px.x,.0)).rgb;
 vec3 right=texture2D(src,uv+vec2(px.x,.0)).rgb;
 float ax=abs(luminance(left-right)),ay=abs(luminance(top-bottom));
 vec3 blend=mix((left+right)*.5,(top+bottom)*.5,(ax+.0001)/(ax+ay+.0002));
 float edge=smoothstep(.049,.83,(ax+ay)/(.056+l));
 col=mix(col,blend,edge*.31);
 col+=clamp(scene-(top+bottom+left+right)*.25,-.22*scene,min(.37*scene,vec3(.081)))*(.42-.29*edge);
 vec2 shift=texel*r*d*lens*.24;
 col.r=mix(col.r,texture2D(src,uv+shift).r,.61*lens);
 col.b=mix(col.b,texture2D(src,uv-shift).b,.61*lens);
 vec3 pos=unproject(uv,z0);
 vec4 prev=oldProjection*vec4(pos,1.);
 vec2 drift=(prev.xy/prev.w*.5+.5-uv)*.12*lens;
 float speed=length(drift/texel);
 if(speed>.82&&first<.5){
    drift*=min(1.,2.2/speed);
    vec3 motion=col*.4+texture2D(src,uv+drift*.29).rgb*.26+texture2D(src,uv+drift*.66).rgb*.2+texture2D(src,uv+drift).rgb*.14;
    col=mix(col,motion,.43*smoothstep(.82,2.15,speed));
 }
 float dist=range(uv);
 if(cabin.w!=0. && outsideCar(pos)) col=windowExposure(uv,col,dist);
 if(dist<46.){
    float span=clamp(dist*.045,.042,1.06);
    vec2 w=texel/texel.y*clamp(span/dist,.012,.074);
    float ao=contact(uv,w*vec2(.33,.02),dist,span)+contact(uv,w*vec2(-.02,.31),dist,span)+
      contact(uv,w*vec2(.45,.4),dist,span)+contact(uv,w*vec2(.45,-.4),dist,span)+
      contact(uv,w*vec2(.096,.131),dist,span*.42)+contact(uv,w*vec2(.131,-.096),dist,span*.42);
    col*=max(.31,1.-ao*.135);
 }
 vec4 haze=texture2D(air,uv)*.38+
    .155*(texture2D(air,uv+texel*vec2(2.,1.))+texture2D(air,uv-texel*vec2(2.,1.))+
          texture2D(air,uv+texel*vec2(1.,-2.))+texture2D(air,uv-texel*vec2(1.,-2.)));
 if(roomGain>0.)col=col*exp(-haze.a*.85)+haze.rgb+haze.a*vec3(.058,.087,.117);
 vec3 bloom=textureLod(light,uv,.25).rgb*.024+textureLod(light,uv,2.1).rgb*.035+
   textureLod(light,uv,4.).rgb*.037+textureLod(light,uv,5.76).rgb*.019;
 float day=1.-roomGain;
 if(filmAmount>0.){
    vec3 wide=textureLod(light,uv,4.63).rgb;
    col=gmDiffusion(col,wide,day);
    float facing=dot(normalize(pos-eyeWorld),normalize(solarWorld));
    col=gmAirTint(col,dist,planes.y,facing,day,airLight);
 }
 float expScale=exp2(texture2D(reading,vec2(.5)).r*8.-4.+manualEV+skyEV*day);
 col=max(vec3(0.),col+bloom)*expScale;
 float y=luminance(col);
 col*=mix(vec3(.82,.963,1.16),vec3(1.045,1.009,.953),smoothstep(.012,.44,y));
 col=mix(vec3(luminance(col)),col,.944);
 if(scan>0.)col=mix(col,luminance(col)*vec3(.64,.91,1.21)+col*.12,.56*scan);
 float vignette=1.-lens*.56*smoothstep(.21,1.93,d);
 col*=vignette;
 vec3 tone=(col*(1.62*col+.387))/(col*(1.56*col+.83)+.32);
 tone+=vec3(.002,.003,.0048);
 tone=gmPrint(tone,day,scan);
 vec2 feather=max(abs(r)-vec2(.907,.896),0.);
 float rim=1.-smoothstep(.074,.114,length(feather));
 tone*=mix(1.,rim,lens);
 float grain=hash(gl_FragCoord.xy+floor(t*30.)*vec2(.312,5.43))-.5;
 if(extended>.5){
    vec3 hdr=tone+3.*(1.-exp(-.13*max(col-1.,vec3(0.))))*rim;
    gl_FragColor=vec4(log2(1.+12.*hdr)/log2(49.)+grain/255.,1.);
 }else{
    gl_FragColor=vec4(clamp(tone,0.,1.),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=grain*mix(.019,.011,filmAmount);
 }
}`

export function recorderOptics(
  renderer: T.WebGLRenderer,
  shared: Uniforms,
  quality: Quality,
  display = true,
) {
  const float = renderer.extensions.has('EXT_color_buffer_float')
  // Adapter negotiation can take over a minute on some HDR displays. Keep
  // metering in FP16 and present SDR until the bridge can take a whole frame.
  let panel: Awaited<ReturnType<typeof hdrPanel>> = null
  if (float && display) {
    void hdrPanel(renderer.domElement).then((ready) => {
      panel = ready
    })
  }
  const type = float ? T.HalfFloatType : T.UnsignedByteType
  const air = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type })
  let a = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type }),
    b = a.clone()
  const u = {
    ...shared,
    filmAmount: filmAmount(),
    gmUpscale: { value: false },
    src: { value: null as T.Texture | null },
    light: { value: null as T.Texture | null },
    z: { value: null as T.DepthTexture | null },
    reading: { value: a.texture },
    air: { value: air.texture },
    dt: { value: 0 },
    first: { value: 1 },
    t: { value: 0 },
    extended: { value: 0 },
    lens: { value: 1 },
    hold: { value: 0 },
    manualEV: { value: 0 },
    roomGain: { value: 0 },
    scan: { value: 0 },
    texel: { value: new T.Vector2() },
    planes: { value: new T.Vector2() },
    reconstruct: { value: new T.Matrix4() },
    oldProjection: { value: new T.Matrix4() },
    eyeWorld: { value: new T.Vector3() },
    cabin: { value:new T.Vector4(0,0,0,0) },
    alongRail: { value:new T.Vector3() },
    solarWorld: {value:new T.Vector3(-.326,.517,-1)},
    airLight: {value:new T.Color(1,1,1)},
    skyEV:{value:0},
  }
  const make = (fragmentShader: string) =>
    new T.ShaderMaterial({
      uniforms: u,
      depthWrite: false,
      depthTest: false,
      vertexShader,
      fragmentShader,
      defines: { STEPS: quality === 'low' ? 17 : quality === 'medium' ? 26 : 42 },
    })
  const adapt = make(meter)
  const rays = make(scattering)
  const sensor = make(develop)
  const quad = new FullScreenQuad(adapt)
  let last = 0
  function finish(
    hdr: T.WebGLRenderTarget,
    highlights: T.Texture,
    camera: T.PerspectiveCamera,
    time: number,
  ) {
    const { width, height } = hdr
    const canvas = renderer.domElement
    const scaled = width !== canvas.width || height !== canvas.height
    u.gmUpscale.value = scaled && !panel?.active
    u.src.value = hdr.texture
    u.z.value = hdr.depthTexture
    u.light.value = highlights
    u.t.value = time
    u.dt.value = Math.max(0, time - last)
    last = time
    u.texel.value.set(1 / width, 1 / height)
    u.planes.value.set(camera.near, camera.far)
    u.eyeWorld.value.copy(camera.position)
    if(u.cabin.value.w!==0) {
      const view=camera.matrixWorldInverse.elements
      const lens=camera.projectionMatrix.elements
      u.alongRail.value.set(view[0]*lens[0],view[1]*lens[5],-view[2])
    }
    u.reconstruct.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    u.extended.value = Number(panel?.active ?? false)
    renderer.setRenderTarget(b)
    quad.material = adapt
    quad.render(renderer)
    const old = a
    a = b
    b = old
    u.reading.value = a.texture
    air.setSize(Math.ceil(width / 3), Math.ceil(height / 3))
    renderer.setRenderTarget(air)
    if (u.roomGain.value > 0) {
      quad.material = rays
      quad.render(renderer)
    } else renderer.clear()
    renderer.setRenderTarget(null)
    quad.material = sensor
    // In HDR the last pass lives in WebGPU. Render only the top-left
    // transport rectangle at scene density. The visible panel stays native.
    if (u.extended.value && scaled) renderer.setViewport(0, canvas.height - height, width, height)
    try {
      quad.render(renderer)
    } finally {
      if (u.extended.value && scaled) renderer.setViewport(0, 0, canvas.width, canvas.height)
    }
    if (u.extended.value) {
      panel?.submit(width, height)
      // A failed copy must not expose the log-encoded transport image.
      if (!panel?.active) {
        u.extended.value = 0
        u.gmUpscale.value = scaled
        quad.render(renderer)
      }
    }
    u.first.value = 0
    u.oldProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  }
  return {
    finish,
    u,
    float,
    get hdr() {
      return !!panel?.active
    },
  }
}
