import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Layout } from './layout'

// Static blocker field for the secondary path only. A thin bookcase or
// partition still occupies at least one voxel. Primary occlusion uses depth.
function blockers(layout: Layout) {
  const dims = [184, 86, 232]
  const bytes = new Uint8Array(dims[0] * dims[1] * dims[2])
  const bounds = new T.Box3()
  for (const b of layout.solids) {
    const p = new T.Vector3(...b.p),
      s = new T.Vector3(...b.size).multiplyScalar(0.5)
    bounds.expandByPoint(p.clone().sub(s))
    bounds.expandByPoint(p.add(s))
  }
  const extent = bounds.getSize(new T.Vector3())
  const inv = new T.Vector3(1, 1, 1).divide(extent)
  for (const b of layout.solids) {
    const cell = (k: number, sign: number) =>
      T.MathUtils.clamp(
        Math.floor(
          (b.p[k] + b.size[k] * sign * 0.5 - bounds.min.getComponent(k)) * inv.getComponent(k) * dims[k],
        ),
        0,
        dims[k] - 1,
      )
    const x0 = cell(0, -1),
      x1 = cell(0, 1)
    for (let z = cell(2, -1); z <= cell(2, 1); z++)
      for (let y = cell(1, -1); y <= cell(1, 1); y++) {
        const row = (z * dims[1] + y) * dims[0]
        bytes.fill(255, row + x0, row + x1 + 1)
      }
  }
  const texture = new T.Data3DTexture(bytes, ...dims)
  texture.format = T.RedFormat
  texture.needsUpdate = true
  return { field: { value: texture }, fieldOrigin: { value: bounds.min }, invExtent: { value: inv } }
}

const n = 18
export const beamGLSL = `
uniform float lamp;
uniform vec3 beamOrigin,beamAim,gridStart;
uniform mat4 beamVP;
uniform sampler2D beamDepth,beamGrid;
uniform float gridStep;
const float N=${n}.;
vec3 localLobe(vec3 g,float f) {
  float z=floor(g.z);
  vec2 p=vec2((g.x+.5+N*z)/(N*N),(g.y+.5+N*f)/(6.*N));
  return mix(texture2D(beamGrid,p).rgb,texture2D(beamGrid,p+vec2(1./N,0.)).rgb,fract(g.z));
}
vec3 lampBounce(vec3 point,vec3 normal){
  vec3 g=(point+normal*.174-gridStart)/gridStep;
  if(any(lessThan(g,vec3(0.)))||any(greaterThanEqual(g,vec3(N-1.))))return vec3(0.);
  vec3 f=vec3(1.,3.,5.)-step(vec3(0.),normal);
  vec3 w=normal*normal;
  float rim=min(min(g.x,min(g.y,g.z)),N-1.-max(g.x,max(g.y,g.z)));
  return lamp*smoothstep(0.,1.6,rim)*(localLobe(g,f.x)*w.x+localLobe(g,f.y)*w.y+localLobe(g,f.z)*w.z);
}
float beamFalloff(vec3 d){
 float r=length(d);
 float a=1.-dot(d/max(r,.001),beamAim);
 return (1.-smoothstep(.066,.089,a))*(.29+.64*exp(-a*64.)+.11*exp(-abs(a-.042)*380.))/(r*r+.37);
}
float litByLamp(vec3 p,vec3 n) {
 vec3 d=p-beamOrigin;
 if(dot(d,beamAim)<.025)return 0.;
 vec4 m=beamVP*vec4(p+n*.007,1.);
 vec3 sc=.5+.5*m.xyz/m.w;
 if(any(greaterThan(abs(sc.xy-.5),vec2(.5)))||sc.z>=1.)return 0.;
 float depth=sc.z-.000035;
 vec2 dx=vec2(.00094,.00094);
 float v=step(depth,texture2D(beamDepth,sc.xy+dx).r)+step(depth,texture2D(beamDepth,sc.xy-dx).r)
  +step(depth,texture2D(beamDepth,sc.xy+vec2(dx.x,-dx.y)).r)+step(depth,texture2D(beamDepth,sc.xy+vec2(-dx.x,dx.y)).r);
 return .25*v*beamFalloff(d)*lamp;
}`

// The reflective shadow map stores diffuse reflectance, normal and depth
// in the lamp's projection. A second GPU pass gathers flux into a small
// camera-local volume rather than integrating the beam at every pixel.
export function handLight(layout: Layout, worldToSite: T.Matrix4, high: boolean) {
  const size = high ? 512 : 320
  const rsm = new T.WebGLRenderTarget(size, size, {
    count: 2,
    depthTexture: new T.DepthTexture(size, size),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
  const grid = new T.WebGLRenderTarget(n * n, n * 6, {
    depthBuffer: false,
    type: high ? T.HalfFloatType : T.UnsignedByteType,
  })
  const shadowCamera = new T.PerspectiveCamera(50, 1, 0.04, 21)
  const uniforms = {
    beamVP: { value: new T.Matrix4() },
    beamAim: { value: new T.Vector3() },
    beamOrigin: { value: new T.Vector3() },
    gridStart: { value: new T.Vector3() },
    gridStep: { value: 0.69 },
    lamp: { value: 0 },
    beamDepth: { value: rsm.depthTexture },
    beamGrid: { value: grid.texture },
  }
  const capture = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexColors: true,
    side: T.DoubleSide,
    uniforms: { worldToSite: { value: worldToSite } },
    vertexShader: `
   uniform mat4 worldToSite;
   out vec3 paint,N;
   void main(){
     paint=color.rgb;
     #ifdef USE_INSTANCING_COLOR
       paint*=instanceColor;
     #endif
     #include <beginnormal_vertex>
     #include <defaultnormal_vertex>
     N=mat3(worldToSite)*transpose(mat3(viewMatrix))*transformedNormal;
     #include <begin_vertex>
     #include <project_vertex>
   }`,
    fragmentShader: `
   in vec3 paint,N;
   layout(location=0) out vec4 diffuseSample;
   layout(location=1) out vec4 normalSample;
   void main(){
     diffuseSample=vec4(paint,1.);
     normalSample=vec4(normalize(N)*(gl_FrontFacing?.5:-.5)+.5,1.);
   }`,
  })
  const inv = new T.Matrix4()
  const resolve = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: {
        ...uniforms,
        ...blockers(layout),
        rebuild: { value: inv },
        surface: { value: rsm.textures[0] },
        orientation: { value: rsm.textures[1] },
      },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
   ${beamGLSL}
   uniform highp sampler3D field;
   uniform sampler2D surface,orientation;
   uniform vec3 fieldOrigin,invExtent;
   uniform mat4 rebuild;
   const int count=${high ? 32 : 18};
   void main(){
     vec2 id=floor(gl_FragCoord.xy);
     vec3 at=gridStart+gridStep*vec3(mod(id.x,N),mod(id.y,N),floor(id.x/N));
     int face=int(id.y/N);
     vec3 outN=vec3(0.);
     outN[face/2]=(face%2==0)?1.:-1.;
     vec3 light=vec3(0.);
     for(int i=0;i<count;i++){
       float r=sqrt((float(i)+.45)/float(count)),a=float(i)*2.3999632;
       vec2 v=.5+vec2(cos(a),sin(a))*.476*r;
       float z=texture2D(beamDepth,v).r;
       if(z>=.999999)continue;
       vec4 q=rebuild*vec4(v*2.-1.,z*2.-1.,1.);
       vec3 p=q.xyz/q.w,nrm=normalize(texture2D(orientation,v).xyz*2.-1.);
       vec3 d=at-p;
       float d2=dot(d,d);
       if(d2>45.||d2<.009)continue;
       vec3 l=d*inversesqrt(d2);
       float geo=max(0.,dot(l,nrm))*max(0.,dot(outN,-l));
       if(geo<=0.)continue;
       vec3 p0=p+nrm*.146;
       float visibility=1.;
       for (int j=1;j<=11;j++) {
         vec3 u=(mix(p0,at,float(j)/12.)-fieldOrigin)*invExtent;
         if(all(lessThan(abs(u-.5),vec3(.5)))&&texture(field,u).r>.5){visibility=0.;break;}
       }
       vec3 ray=p-beamOrigin;
       float axial=dot(ray,beamAim);
       // Projected patch area proportional to squared axial depth.
       light+=visibility*geo*texture2D(surface,v).rgb*beamFalloff(ray)*axial*axial/(d2+.24);
     }
     gl_FragColor=vec4(light*vec3(8.1,8.85,9.2)/float(count),1.);
   }`,
    }),
  )
  const d = new T.Vector3(),
    siteToWorld = worldToSite.clone().invert()
  const previous = new T.Matrix4()
  function update(
    renderer: T.WebGLRenderer,
    room: T.Scene,
    camera: T.PerspectiveCamera,
    on: boolean,
    shoulder: T.Vector3,
  ) {
    const active = uniforms.lamp.value > 0
    uniforms.lamp.value = on ? 1 : 0
    if (!on) return
    camera.updateMatrixWorld()
    if (active && previous.equals(camera.matrixWorld) && shadowCamera.position.equals(shoulder)) return
    previous.copy(camera.matrixWorld)
    camera.getWorldDirection(d)
    d.multiplyScalar(camera.position.distanceTo(shoulder) + 4).add(camera.position)
    shadowCamera.position.copy(shoulder)
    shadowCamera.lookAt(d)
    shadowCamera.getWorldDirection(d)
    shadowCamera.updateMatrixWorld()
    uniforms.beamOrigin.value.copy(shadowCamera.position).applyMatrix4(worldToSite)
    uniforms.beamAim.value.copy(d).transformDirection(worldToSite)
    uniforms.gridStart.value
      .copy(uniforms.beamOrigin.value)
      .addScaledVector(uniforms.beamAim.value, 3.55)
      .addScalar(-uniforms.gridStep.value * (n - 1) * 0.5)
    uniforms.beamVP.value
      .multiplyMatrices(shadowCamera.projectionMatrix, shadowCamera.matrixWorldInverse)
      .multiply(siteToWorld)
    inv.copy(uniforms.beamVP.value).invert()
    const saved = renderer.getRenderTarget(),
      override = room.overrideMaterial
    try {
      room.overrideMaterial = capture
      renderer.setRenderTarget(rsm)
      renderer.render(room, shadowCamera)
      renderer.setRenderTarget(grid)
      resolve.render(renderer)
    } finally {
      room.overrideMaterial = override
      renderer.setRenderTarget(saved)
    }
  }
  return { uniforms, update }
}
