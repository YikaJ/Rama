import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { grainMap } from './fabric'

// Render a continuous gas atmosphere once. Shading, spherical projection,
// limb scattering and the moving star field remain live at camera resolution.
const vertexShader = `varying vec2 v;
void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`
export function gasSky(renderer: T.WebGLRenderer) {
  const target = new T.WebGLRenderTarget(3072, 1536, {
    depthBuffer: false,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
    wrapS: T.RepeatWrapping,
  })
  const paint = new T.ShaderMaterial({
    vertexShader,
    depthWrite: false,
    depthTest: false,
    uniforms: { grain: { value: grainMap() } },
    fragmentShader: `
   varying vec2 v;
   uniform sampler2D grain;
   float n(vec2 p){
     vec2 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);
     return texture2D(grain,(q+f+.5)/512.).r;
   }
   float fbm(vec2 p){
     float sum=0.,s=.49;
     for(int i=0;i<7;i++){
       sum+=s*n(p);p=mat2(1.63,1.18,-1.18,1.63)*p+vec2(-9.,3.7);s*=.51;
     }
     return sum;
   }
   void main(){
     vec2 q=v*vec2(3.,1.);
     for(int i=0;i<5;i++){
       vec2 loc=vec2(.56*float(i)+.38,.44+.154*sin(float(i)*3.7));
       vec2 d=(q-loc)*vec2(1.,2.53);
       float a=3.74*exp(-180.*dot(d,d));
       q+= (mat2(cos(a),sin(a),-sin(a),cos(a))*d-d)*vec2(1.,.395);
     }
     vec2 drift=vec2(fbm(q*8.),fbm(q*12.+57.))-.5;
     q+=drift*.033;
     float flow=fbm(q*vec2(7.,121.));
     float eddy=fbm(q*vec2(65.,273.)+drift*2.);
     float bands=fbm(q*vec2(2.4,62.)+flow*.62);
     float wisps=fbm(q*vec2(174.,661.)+drift*.87);
     float h=bands*.48+eddy*.145+flow*.196+wisps*.18;
     vec3 c=mix(vec3(.002,.008,.036),vec3(.027,.103,.242),smoothstep(.317,.614,h));
     c=mix(c,vec3(.261,.51,.666),smoothstep(.525,.76,h));
     c+=vec3(.221,.319,.39)*smoothstep(.537,.832,eddy)*smoothstep(.39,.713,bands)*(.44+wisps*.86);
     gl_FragColor=vec4(c,1.);
   }`,
  })
  const sceneBG = new FullScreenQuad(paint),
    old = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  sceneBG.render(renderer)
  renderer.setRenderTarget(old)
  sceneBG.dispose()
  paint.dispose()
  const uniforms = {
    clouds: { value: target.texture },
    rim: { value: new T.Vector4() },
    aspect: { value: 2.2 },
    power: { value: 1 },
    world: { value: new T.Matrix3() },
    lens: { value: 0.4 },
    sun: { value: new T.Vector3() },
  }
  const material = new T.ShaderMaterial({
    depthWrite: false,
    depthTest: true,
    depthFunc: T.LessEqualDepth,
    vertexShader,
    uniforms,
    fragmentShader: `
   varying vec2 v;uniform sampler2D clouds;uniform vec4 rim;uniform float aspect,power,lens;uniform mat3 world;uniform vec3 sun;
   float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
   void main(){
     vec2 uv=(v-.5)*vec2(aspect,1.);
     vec3 ray=world*normalize(vec3(uv*2.*lens,-1.));
     vec2 star=vec2(atan(ray.z,ray.x),asin(ray.y))*188.;
     float r=hash(floor(star)),d=length(fract(star)-.5);
     vec3 c=vec3(.00036,.00078,.0016);
     c+=smoothstep(.969,1.,r)*exp(-d*d*195.)*mix(vec3(.049,.098,.16),vec3(.35,.29,.213),r)*power;
     vec2 p=uv-rim.xy;
     p=mat2(cos(rim.w),-sin(rim.w),sin(rim.w),cos(rim.w))*p/rim.z;
     float rad=length(p),limb=(rad-1.)*rim.z;
     vec3 N=vec3(p,sqrt(max(0.,1.-rad*rad)));
     float facing=smoothstep(-.124,.932,dot(N,sun));
     if(rad<1.){
       vec2 mapped=vec2(.5+atan(N.x,N.z)/6.28318,.5+asin(N.y)/3.14159);
       vec3 bands=texture2D(clouds,mapped).rgb;
       float e=1.-N.z;
       c=bands*(.035+facing*1.36)+pow(e,3.)*vec3(.009,.107,.331)*(.11+facing);
       c+=vec3(.14,.38,.68)*pow(e,8.)*facing;
     }
     float hot=.054+facing;
     c+=hot*vec3(.182,.505,1.17)*exp(-abs(limb)*157.);
     c+=hot*vec3(.015,.056,.174)*exp(-abs(limb)*26.);
     c+=vec3(.46,.938,1.76)*exp(-abs(limb)*660.)*hot;
     gl_FragColor=vec4(c,1.);
   }`,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 890
  function set(
    camera: T.PerspectiveCamera,
    x: number,
    y: number,
    r: number,
    tilt: number,
    stars: number,
  ) {
    uniforms.aspect.value = camera.aspect
    uniforms.world.value.setFromMatrix4(camera.matrixWorld)
    uniforms.lens.value = Math.tan((camera.fov * Math.PI) / 360)
    uniforms.rim.value.set(x, y, r, tilt)
    uniforms.power.value = stars
    const a = -Math.atan2(y, x)
    uniforms.sun.value.set(-Math.cos(a - tilt), Math.sin(a - tilt), -0.116).normalize()
  }
  return { mesh, set, dispose: () => target.dispose() }
}
