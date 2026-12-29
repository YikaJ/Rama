import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { grainMap } from '../opening/fabric'
import { parkMaps } from './ground'
import { fountainZ } from './plan'
import { mesh, ring } from './kit'

// Carved stone courses enclose an actual recessed basin. The top course
// stands clear of the water with a dark return underneath the lip.
export function coping(root: T.Group) {
  const { marble, stria, pits } = parkMaps()
  const shape = new T.LatheGeometry(
    [
      [8.494, 0.069],
      [8.494, 0.424],
      [8.503, 0.461],
      [8.527, 0.472],
      [9.5, 0.472],
      [9.524, 0.464],
      [9.536, 0.44],
      [9.536, 0.35],
      [9.49, 0.342],
      [9.35, 0.342],
      [9.31, 0.291],
      [9.31, 0.134],
      [9.43, 0.117],
      [9.48, 0.067],
      [9.48, 0.04],
      [8.494, 0.04],
    ].map(([x, y]) => new T.Vector2(x, y)),
    256,
  )
  const stone = new T.MeshStandardMaterial({ roughness: 0.71, side: T.DoubleSide })
  stone.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      bedrock: { value: marble },
      fissures: { value: stria },
      pitNormal: { value: pits },
    })
    s.vertexShader =
      'varying vec3 kerb;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nkerb=position;')
    s.fragmentShader =
      'varying vec3 kerb;uniform sampler2D bedrock,fissures,pitNormal;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float r=length(kerb.xz);
      float n=atan(kerb.x,kerb.z)*64./6.283185;
      float d=abs(fract(n+.5)-.5)*.92;
      vec2 uvCut=kerb.xz*.52+vec2(.47,-.21)*kerb.y;
      vec3 raw=texture2D(bedrock,uvCut).rgb;
      vec2 bump=texture2D(pitNormal,uvCut*1.4).rg-.5;
      vec2 fault=texture2D(fissures,uvCut).rg-.5;
      float joint=smoothstep(.002,.004+fwidth(d),d);
      float wash=raw.r+dot(fault,bump)*.21;
      float lip=smoothstep(.331,.384,kerb.y);
      float wet=1.-smoothstep(8.61,9.27,r+.31*wash);
      diffuseColor.rgb=mix(vec3(.093,.101,.106),vec3(.66,.626,.546),lip)*(.42+.91*wash)*(.39+.61*joint)*(1.-wet*.41);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor*=1.-.54*wet;',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec2 flakes=bump*.24+fault*.25;
      normal=normalize(normal+mat3(viewMatrix)*vec3(flakes.x,.0,flakes.y));
    `,
        )
  }
  const rim = mesh(root, shape, stone, 0, 0, fountainZ)
  rim.receiveShadow = rim.castShadow = true
  const channels = new T.MeshStandardMaterial({ color: 0x343d38, roughness: 0.29, metalness: 0.73 })
  ring(root, 9.735, 0.15, 0.081, channels, fountainZ)
  for (const r of [8.52, 8.545, 9.406, 9.431]) ring(root, r, 0.009, 0.475, channels, fountainZ)
}

// The impact ring moves with pressure. Secondary waves expand away from
// each landing site and feed the same normal used for Fresnel and glare.
export function basin(root: T.Group, clock: { value: number }, head: { value: number }) {
  const pool = new Reflector(new T.CircleGeometry(8.501, 144), {
    textureWidth: 640,
    textureHeight: 384,
    multisample: 0,
    shader: {
      uniforms: {
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        color: { value: null },
        t: { value: 0 },
        head: { value: 1 },
        reflected: { value: 0 },
        eddies: { value: null },
      },
      vertexShader: `
       varying vec3 world;
       varying vec2 pond;
       varying vec4 projected;
       uniform mat4 textureMatrix;
       void main(){
         projected=textureMatrix*vec4(position,1.);
         world=(modelMatrix*vec4(position,1.)).xyz;
         pond=position.xy*vec2(1.,-1.);
         gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
       }`,
      fragmentShader: `
       varying vec3 world;
       varying vec2 pond;
       varying vec4 projected;
       uniform float t,head,reflected;
       uniform sampler2D tDiffuse,eddies;
       void main(){
         float r=length(pond);
         vec2 eyeVec=normalize(pond+.001);
         vec3 V=normalize(cameraPosition-world);
         vec2 noise=texture2D(eddies,pond*.037+vec2(.0034,.001)*t).rg-.5;
         vec2 chop=texture2D(eddies,pond*.095-vec2(.001,.007)*t).gb-.5;
         float around=atan(pond.x,pond.y)*84./6.283185;
         vec2 local=vec2(.55*(fract(around+.5)-.5),r-4.17-3.23*head);
         float d=length(local+vec2(.138*chop.x,.137*noise.g));
         float impact=min(d,.54*abs(r-1.66*head));
         float turbulence=smoothstep(-.29,.37,.68*chop.r+noise.y);
         float foam=exp(-max(.0,impact+chop.g*.19)*(3.36+1.98*turbulence))*head;
         float wave=sin(d*35.-t*9.6)+.57*sin((r+noise.r*.08)*41.+t*11.4);
         vec2 slope=noise*.077+chop*.044+eyeVec*wave*.083*exp(-d*.49)*head;
         vec3 N=normalize(vec3(slope.x,1.,slope.y));
         vec3 reflectedRay=reflect(-V,N);
         float f=.034+.86*pow(1.-max(0.,dot(N,V)),4.5);
         vec2 tiles=(pond+slope*.43)*5.5;
         vec2 grout=smoothstep(vec2(.457),vec2(.497),abs(fract(tiles)-.5));
         float caustic=pow(max(.0,1.-abs(noise.r+chop.y)),12.);
         vec3 bed=vec3(.031,.103,.099)*(.87+.72*caustic-.47*max(grout.x,grout.y))*(1.-smoothstep(7.9,8.51,r));
         vec3 glow=mix(vec3(.113,.174,.195),vec3(.58,.69,.72),abs(reflectedRay.y));
         if(reflected>.0 && projected.w>.0){
           vec2 uv=projected.xy/projected.w+slope*.22;
           glow=mix(glow,texture2D(tDiffuse,clamp(uv,.001,.999)).rgb,reflected);
         }
         vec3 lightDir=normalize(vec3(-.326,.517,-1.));
         float glints=pow(max(.0,dot(lightDir,reflectedRay)),376.);
         vec3 water=mix(bed,glow,f)+glints*vec3(3.1,2.7,2.1);
         water=mix(water,vec3(.86,.96,.937),clamp(foam*(.32+.59*turbulence+.34*chop.x),0.,1.));
         gl_FragColor=vec4(water,1.);
         #include <tonemapping_fragment>
         #include <colorspace_fragment>
       }`,
    },
  })
  pool.rotation.x = -Math.PI / 2
  pool.position.set(0, 0.403, fountainZ)
  root.add(pool)
  const u = (pool.material as T.ShaderMaterial).uniforms
  u.eddies.value = grainMap()
  u.t = clock
  u.head = head
  let direct: T.Camera | undefined
  const draw = pool.onBeforeRender
  const view = new T.Matrix4(),
    projection = new T.Matrix4()
  let at = -1
  pool.onBeforeRender = (renderer, scene, camera, ...args) => {
    if (scene.overrideMaterial || direct !== camera) return
    const d = camera.position.distanceTo(pool.position)
    u.reflected.value = 1 - T.MathUtils.smoothstep(d, 21, 30)
    if (u.reflected.value === 0) return
    if (
      view.equals(camera.matrixWorld) &&
      projection.equals(camera.projectionMatrix) &&
      Math.abs(at - clock.value) < 1 / 24
    )
      return
    at = clock.value
    view.copy(camera.matrixWorld)
    projection.copy(camera.projectionMatrix)
    pool.camera.layers.mask = camera.layers.mask
    draw.call(pool, renderer, scene, camera, ...args)
  }
  return (camera?: T.Camera) => {
    direct = camera
  }
}
