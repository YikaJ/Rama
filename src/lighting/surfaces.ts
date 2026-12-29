import * as T from 'three'
import { asset } from '../scene/paths'
import { irradianceGLSL } from './transport'
import { beamGLSL } from './beam'
import { wearerShade } from './wearerShade'
export type Uniforms = Record<string, T.IUniform>
export type FinishMaps = { base: T.Texture; detail: T.Texture; packed: T.Texture }
export async function surfaceMaps(path: string, aniso = 8, opening = false): Promise<FinishMaps> {
  const load = new T.TextureLoader()
  const [base, detail, packed] = await Promise.all(
    ['Diffuse', 'nor_gl', 'arm'].map(async (name) => {
      const t = await load.loadAsync(
        asset(
          opening
            ? path + '_' + (name === 'Diffuse' ? 'diff' : name) + '_1k.jpg'
            : path + '-' + name + '.webp',
        ),
      )
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = aniso
      return t
    }),
  )
  base.colorSpace = T.SRGBColorSpace
  return { base, detail, packed }
}
export const sunGLSL = `
 uniform sampler2D solarDepth;
 uniform mat4 solarVP;
 uniform vec3 solarDir;
 uniform float shadowTexel;
 float sunVisibility(vec3 p,vec3 n){
    vec3 u=(solarVP*vec4(p+n*.002,1.)).xyz*.5+.5;
    if(any(greaterThan(abs(u-.5),vec3(.5))))return 0.;
    // Compare each tap against its point on the receiver plane. A single
    // constant bias produces dotted streaks at grazing sun angles.
    vec3 plane=transpose(inverse(mat3(solarVP)))*n;
    vec2 slope=clamp(-plane.xy/max(.0001,abs(plane.z))*sign(plane.z),vec2(-2.),vec2(2.));
    vec2 g=u.xy/shadowTexel-.5, f=fract(g);
    float lit=0.,total=0.;
    for(int j=-1;j<=2;j++)for(int i=-1;i<=2;i++){
       vec2 v=vec2(float(i),float(j))-f;
       vec2 weight=vec2(2.)-abs(v);
       float bias=.000042+shadowTexel*.042;
       float ref=u.z+dot(slope,v)*shadowTexel-bias;
       lit+=weight.x*weight.y*step(ref,texture2D(solarDepth,u.xy+v*shadowTexel).x);
       total+=weight.x*weight.y;
    }
    return lit/total;
 }`
const vertexShader = `
#include <common>
#include <skinning_pars_vertex>
uniform mat4 toSite;
attribute vec2 bakeUV;
varying vec3 albedo,site,geom,positionWorld;
varying vec2 mapUV,chart;
void main(){
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 p=vec4(transformed,1.);
  albedo=color.rgb;
  #ifdef USE_INSTANCING_COLOR
  albedo*=instanceColor;
  #endif
  #ifdef USE_INSTANCING
    p=instanceMatrix*p;
  #endif
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  geom=normalize(mat3(toSite)*transpose(mat3(viewMatrix))*transformedNormal);
  vec4 wp=modelMatrix*p;
  positionWorld=wp.xyz;
  site=(toSite*wp).xyz;
  chart=bakeUV;
  mapUV=uv;
  gl_Position=projectionMatrix*viewMatrix*wp;
}`

const fragmentShader = `
varying vec3 albedo,site,geom,positionWorld;
varying vec2 mapUV,chart;
uniform mat4 toSite,mirrorVP;
uniform vec3 solarPower;
uniform vec3 capturePoint;
uniform vec3 localLamp[2];
uniform vec2 tiling;
uniform sampler2D base,detail,packedMap,mirrorBuffer;
uniform samplerCube localSpecular;
uniform float rough,metal,relief,glow,mirrorGain,roomSpec,time,age;
${irradianceGLSL}
${sunGLSL}
${beamGLSL}
${wearerShade}
const float pi=3.14159265;
vec3 bump(vec3 n,vec2 uv,vec3 b){
  vec3 du=dFdx(site),dv=dFdy(site);
  vec2 u=dFdx(uv),v=dFdy(uv);
  vec3 bitangent=cross(n,du),tangent=cross(dv,n);
  vec3 tx=tangent*u.x+bitangent*v.x,ty=tangent*u.y+bitangent*v.y;
  float scale=inversesqrt(max(1.e-14,max(dot(tx,tx),dot(ty,ty))));
  return normalize(n+relief*(tx*b.x+ty*b.y)*scale);
}
// GGX, Smith correlated visibility and Schlick Fresnel in linear light.
vec3 specBRDF(vec3 n,vec3 v,vec3 l,vec3 f0,float r){
  vec3 h=normalize(l+v);
  float nv=max(.001,dot(n,v)),nl=max(.001,dot(n,l)),nh=max(.0,dot(n,h));
  float a=max(.0025,r*r),a2=a*a;
  float den=nh*nh*(a2-1.)+1.;
  float D=a2/(pi*den*den);
  float V=.5/max(.001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  return D*V*mix(f0,vec3(1.),pow(1.-max(.0,dot(h,v)),5.));
}
vec3 direct(vec3 n,vec3 v,vec3 l,vec3 diffuse,vec3 f0,float a){
  return max(0.,dot(l,n))*(diffuse+pi*specBRDF(n,v,l,f0,a));
}
vec3 parallax(vec3 d){
  vec3 box=mix(vec3(-9.4,.0,-9.55),vec3(9.5,8.66,7.25),step(vec3(.0),d));
  vec3 t=(box-site)/vec3(abs(d.x)<.0001?.0001:d.x,abs(d.y)<.0001?.0001:d.y,abs(d.z)<.0001?.0001:d.z);
  float f=min(t.x,min(t.y,t.z));
  vec3 local=f>0.?site+d*f-capturePoint:d;
  return transpose(mat3(toSite))*local;
}
void main(){
  vec3 eye=(toSite*vec4(cameraPosition,1.)).xyz;
  vec3 v=normalize(eye-site);
  vec3 g=normalize(geom)*(gl_FrontFacing?1.:-1.);
  vec3 n=g;
  vec2 tc=mapUV/tiling;
  vec3 surface=albedo;
  float a=rough, occlusion=1.;
  #ifdef INK
    vec4 ink=texture2D(base,tc);
    if(ink.a<.44)discard;
    surface*=ink.rgb;
    a+=.07*(.5-ink.r);
  #endif
  #ifdef HAS_MAPS
    vec3 paint=texture2D(base,tc).rgb;
    vec3 arm=texture2D(packedMap,tc).rgb;
    vec3 fine=texture2D(detail,tc).rgb*2.-1.;
    occlusion=mix(1.,arm.r,.72);
    a=clamp(a*(.38+.91*arm.g),.097,.96);
    n=bump(g,tc,fine);
    if(metal>.5){
      surface*=.74+.98*sqrt(paint.rgb);
      a=clamp(.215+arm.g*.13+fine.r*.09,.15,.51);
    }else surface*=paint;
    #ifdef FLOOR
      // The honed paving is sealed. Water follows the grout and the lip
      // of the clock basin, not an identical gloss over the whole floor.
      float grout=1.-smoothstep(.47,.634,arm.r);
      float lip=length(site.xz-vec2(-1.08,-1.70))-2.56;
      float mineral=texture2D(packedMap,tc*.512+vec2(.31,.56)).g;
      float seal=.31+.11*cos(site.x*.82+sin(site.z))+.09*sin(site.z*1.57)+.67*exp(-abs(lip)*.82);
      float wet=smoothstep(.363,.662,seal+.79*(mineral-.382)+.49*(arm.r-.667));
      a=clamp(mix(a,.109,wet*.93)+.21*grout,.096,.81);
      surface*=mix(1.,.48,wet)*(1.-.48*grout);
      n=normalize(mix(n,g,.68*wet));
      n=normalize(n);
    #endif
    // Discolouration is local to the skirting and recesses.
    float patina=exp(-4.5*abs(site.y))*(1.-abs(g.y));
    surface*=1.-age*(patina*(.46+.21*arm.g)+.055*(1.-occlusion));
  #endif
  #ifdef WATER
    float w=length(site.xz-vec2(-1.08,-1.7));
    vec2 wave=texture2D(detail,site.xz*.56+vec2(.006*time,.016*time)).xy-.5;
    vec2 f=(.014*sin(w*32.-time*1.34)+.006*sin(w*59.-time*1.84))*normalize(site.xz-vec2(-1.08,-1.7));
    n=normalize(g+vec3(f.x+wave.x*.16,0.,f.y+wave.y*.15));
    a=.095;
  #endif
  vec3 f0=mix(vec3(.046),clamp(surface,.03,.95),metal);
  vec3 diffuse=surface*(1.-metal);
  vec3 gi=chart.x>=0.?unpackGI(texture2D(giMap,chart)):sampleProbes(site,g);
  float nl=dot(g,solarDir);
  float visibility=nl>.0?sunVisibility(site,g):.0;
  if(visibility>.0)visibility*=bodyVisibility(positionWorld);
  vec3 result=gi*(diffuse+metal*surface*.36)*occlusion;
  result+=solarPower*visibility*direct(n,v,solarDir,diffuse,f0,a);
  #ifdef LEAF
    if(nl<0.)result+=diffuse*solarPower*.43*(-nl)*sunVisibility(site,-g);
  #endif
  for(int j=0;j<2;j++){
    vec3 lampVector=localLamp[j]-site;
    float d2=dot(lampVector,lampVector);
    if(d2<5.8&&lampVector.y>.005&&site.y>.91){
       vec3 l=normalize(lampVector);
       float shade=smoothstep(.1,.68,l.y)*(1.-smoothstep(3.9,5.8,d2));
       result+=direct(n,v,l,diffuse,f0,max(.365,a))*shade*vec3(.297,.185,.092)/(d2+.174);
    }
  }
  if(lamp>.0){
    vec3 l=normalize(beamOrigin-site);
    result+=vec3(13.7,15.7,17.9)*litByLamp(site,g)*direct(n,v,l,diffuse,f0,max(.18,a));
    result+=giGain*lampBounce(site,g)*diffuse;
  }
  float nv=max(dot(n,v),0.);
  vec3 fresnel=f0+(max(vec3(1.-a),f0)-f0)*pow(1.-nv,5.);
  vec3 reflected=vec3(.088,.114,.16);
  if(roomSpec>.5){
    vec3 ray=reflect(-v,n);
    reflected=textureLod(localSpecular,parallax(ray),sqrt(a)*6.2).rgb;
  }
  #if defined(FLOOR)||defined(WATER)
    if(mirrorGain>.0){
      vec4 clip=mirrorVP*vec4(site,1.);
      vec2 uv=clip.xy/clip.w*.5+.5;
      float border=1.-smoothstep(.41,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
      vec2 deflect=n.xz*.09;
      vec3 sharp=textureLod(mirrorBuffer,uv+deflect,clamp(a*a*15.,.23,5.)).rgb;
      reflected=mix(reflected,sharp,border*mirrorGain);
    }
  #endif
  result+=min(vec3(12.),reflected)*fresnel*occlusion*(1.-a*.69);
  result+=surface*glow;
  gl_FragColor=vec4(max(result,vec3(.0)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function finishMaterial(
  shared: Uniforms,
  opts: {
    maps?: FinishMaps
    ink?: T.Texture
    scale?: number
    rough?: number
    metal?: number
    relief?: number
    glow?: number
    mode?: 'floor' | 'water' | 'leaves'
  },
) {
  const { maps, scale = 1, rough = 0.65, metal = 0, relief = 0.4, glow = 0, mode } = opts
  const shader = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    vertexColors: true,
    side: T.DoubleSide,
    defines: {
      ...(opts.ink ? { INK: 1 } : {}),
      ...(maps ? { HAS_MAPS: 1 } : {}),
      ...(mode === 'floor' ? { FLOOR: 1 } : {}),
      ...(mode === 'water' ? { WATER: 1 } : {}),
      ...(mode === 'leaves' ? { LEAF: 1 } : {}),
    },
    uniforms: {
      ...shared,
      base: { value: opts.ink || maps?.base || null },
      detail: { value: maps?.detail || null },
      packedMap: { value: maps?.packed || null },
      tiling: { value: new T.Vector2(scale, scale) },
      rough: { value: rough },
      metal: { value: metal },
      glow: { value: glow },
      relief: { value: relief },
      age: { value: mode ? 0 : 1 },
    },
  })
  Object.assign(shader.defaultAttributeValues, { bakeUV: [-1, -1] })
  return shader
}
