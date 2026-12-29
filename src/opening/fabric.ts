import * as T from 'three'
import { asset as resource } from '../scene/paths'
import { Parts, tau, type V } from '../models/parts'
import { random } from '../models/structure'

export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const right = vec(1),
  up = vec(0, 1),
  out = vec(0, 0, 1)
export const xyz = (p: T.Vector3) => p.toArray() as V
export const origin: V = [0, 0, 0]

// Reusable surface grain. The macro scratches on rails have physical scale,
// while the pressure suit uses a much finer weave and dark recessed seams.
let grain: T.DataTexture | undefined
export function grainMap() {
  if (grain) return grain
  const size = 512,
    bytes = new Uint8Array(size * size * 4),
    rng = random(78191)
  for (let i = 0; i < size * size; i++) {
    const v = rng()
    bytes[i * 4] = 255 * v
    bytes[i * 4 + 1] = Math.floor(255 * rng())
    bytes[i * 4 + 2] = Math.floor(255 * rng())
    bytes[i * 4 + 3] = 255
  }
  for (let i = 0; i < 1200; i++) {
    const x = Math.floor(rng() * size),
      y = Math.floor(rng() * size),
      w = 1 + rng() ** 5 * 53,
      a = rng() * tau
    for (let j = 0; j < w; j++) {
      const u = (x + Math.floor(j * Math.cos(a)) + size) % size,
        v = (y + Math.floor(j * Math.sin(a)) + size) % size
      bytes[(v * size + u) * 4 + 2] = 255
      bytes[(v * size + u) * 4 + 1] = 0
    }
  }
  const tex = new T.DataTexture(bytes, size, size)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  grain = tex
  return tex
}
type Surface = 'fabric' | 'plate' | 'rubber' | 'enamel' | 'rail' | 'cord'
const photos = ['denmin_fabric_02', 'metal_plate_02', 'rusty_metal_03'] as const
const library = new Map<string, T.Texture>()
const pending: Promise<unknown>[] = []
export function loadSurfaces() {
  const loader = new T.TextureLoader()
  for (const asset of photos) {
    for (const map of ['diff', 'nor_gl', 'arm']) {
      const key = asset + '_' + map
      if (library.has(key)) continue
      pending.push(
        new Promise((ok, fail) => {
          const tex = loader.load(resource('/opening/' + key + '_1k.jpg'), ok, undefined, fail)
          tex.wrapT = tex.wrapS = T.RepeatWrapping
          tex.anisotropy = 4
          library.set(key, tex)
        }),
      )
    }
  }
  return Promise.all(pending)
}
export function stock(
  color: number,
  type: Surface = 'plate',
  metalness = 0.44,
  roughness = 0.56,
  tailored = false,
) {
  const m = new T.MeshStandardMaterial({ color, metalness, roughness })
  const cl = type === 'fabric',
    seam = type === 'cord',
    worn = type === 'rail',
    paint = type === 'enamel',
    rubber = type === 'rubber'
  const size = cl ? 2.28 : seam ? 8.4 : worn ? 2.34 : rubber ? 3.4 : paint ? 1.01 : 0.74
  const asset = photos[cl || seam ? 0 : worn ? 2 : 1]
  m.onBeforeCompile = (shader) => {
    shader.uniforms.grime = { value: grainMap() }
    shader.uniforms.pattern = { value: library.get(asset + '_diff') }
    shader.uniforms.micro = { value: library.get(asset + '_nor_gl') }
    shader.uniforms.orm = { value: library.get(asset + '_arm') }
    const vars = 'varying vec3 panelP;varying vec3 panelN;\n'
    shader.vertexShader =
      vars +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    panelP=${tailored ? 'vec3(uv,0.)' : 'position'};
    panelN=normal;
    #ifdef USE_INSTANCING
      panelP=(instanceMatrix*vec4(position,1.)).xyz;
      panelN=normalize(mat3(instanceMatrix)*normal);
    #endif
   `,
      )
    shader.fragmentShader =
      vars +
      `
    uniform sampler2D grime,pattern,micro,orm;
    vec3 tangentDetail(vec3 N,vec3 pos,vec2 tc,vec2 bump){
      vec3 dx=dFdx(pos),dy=dFdy(pos);
      vec2 s=dFdx(tc),t=dFdy(tc);
      vec3 v=cross(dy,N),w=cross(N,dx);
      vec3 tangent=v*s.x+w*t.x;
      vec3 bitan=v*s.y+w*t.y;
      float iv=inversesqrt(max(1.e-17,max(dot(tangent,tangent),dot(bitan,bitan))));
      return normalize(N+iv*(tangent*bump.x+bitan*bump.y));
    }
   ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    vec3 n=abs(normalize(panelN));
    vec2 uvPlate=(n.x>n.y&&n.x>n.z?panelP.zy:(n.y>n.z?panelP.xz:panelP.xy))*${size.toFixed(2)};
    ${tailored ? 'uvPlate=panelP.xy*2.28;' : ''}
    uvPlate+=vec2(.263,.538);
    vec3 pat=texture2D(pattern,uvPlate).rgb;
    vec3 arm=texture2D(orm,uvPlate).rgb;
    vec2 surfaceDetail=texture2D(micro,uvPlate).rg*2.-1.;
    vec3 grain=texture2D(grime,uvPlate*.56).rgb;
    vec3 wear=texture2D(grime,uvPlate*.074).rgb;
    vec3 extra=texture2D(pattern,uvPlate*.351+.23).rgb;
    float lum=dot(pat,vec3(.26,.56,.18));
    float scratch=1.-smoothstep(.016,.12,grain.g+1.-grain.b);
    float edge=0.;
    ${
      cl
        ? `
      float weave=clamp(.565+1.14*lum+(extra.g-.31)*.58,.36,1.37);
      diffuseColor.rgb*=weave*mix(.65,1.,arm.r)*(.87+.15*grain.r);
      surfaceDetail=(surfaceDetail+vec2(.076,.033))*1.97;
      float stripe=sin((panelP.x+panelP.z)*153.+panelP.y*53.);
      diffuseColor.rgb*=1.+.024*stripe;
    `
        : seam
          ? `
      diffuseColor.rgb*=.53+lum*1.27;
      surfaceDetail*=1.43;
    `
          : worn
            ? `
      float oxide=1.-smoothstep(.275,.376,lum);
      edge=smoothstep(.65,.77,wear.r+.26*oxide+.062*grain.g-.24*arm.r);
      diffuseColor.rgb*=clamp((pat.r-.39)*1.74+.71,.24,1.17);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.092,.079,.056)*(1.+.66*grain.r),min(1.,edge+oxide*.62));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.33,.24),smoothstep(.914,.967,grain.r*.32+oxide*.52+wear.b*.21));
      surfaceDetail=surfaceDetail*4.07+(grain.rg-.5)*.083;
    `
            : `
      float grit=clamp(.76+(lum-.29)*3.94+(extra.r-.33)*1.97,.264,1.19);
      edge=(1.-smoothstep(.19,.27,pat.r))*smoothstep(.41,.66,wear.r);
      diffuseColor.rgb*=grit*arm.r;
      diffuseColor.rgb+=vec3(.096,.085,.072)*scratch;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.119,.114,.101),edge*.6);
      surfaceDetail*=3.4;
    `
    }
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+(arm.g-.67)*.81+(pat.g-.32)*.32+(grain.r-.5)*.156-.15*edge,.16,.956);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    #include <normal_fragment_maps>
    normal=tangentDetail(normal,-vViewPosition,uvPlate,surfaceDetail);
   `,
        )
  }
  m.customProgramCacheKey = () => 'opening_v2_' + type + (tailored ? '_garment' : '')
  return m
}
export const glow = (c: number, s: number) =>
  new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(s) })
export const mat = {
  white: stock(0xc8c0ac, 'fabric', 0.04, 0.83),
  teal: stock(0x2d4449, 'fabric', 0.06, 0.75),
  lining: stock(0x28292d, 'fabric', 0.03, 0.88),
  worn: stock(0x918b7b, 'fabric', 0.03, 0.9),
  rubber: stock(0x1c2225, 'rubber', 0.1, 0.82),
  charcoal: stock(0x393737, 'rubber', 0.14, 0.7),
  metallic: stock(0x818687, 'plate', 0.81, 0.35),
  steel: stock(0x484f57, 'plate', 0.72, 0.48),
  deep: stock(0x202834, 'plate', 0.62, 0.61),
  ivory: stock(0xbab9ad, 'enamel', 0.31, 0.53),
  orange: stock(0xbd501e, 'enamel', 0.32, 0.5),
  rail: stock(0xe8ab2e, 'rail', 0.37, 0.47),
  copper: stock(0xb07436, 'enamel', 0.71, 0.44),
  bronze: stock(0xcf9a5b, 'plate', 0.79, 0.36),
  black: stock(0x090e12, 'rubber', 0.06, 0.66),
  maroon: stock(0x852b15, 'enamel'),
  red: stock(0xb12c16, 'cord', 0.09, 0.61),
  glass: new T.MeshStandardMaterial({ color: 0x162132, metalness: 0.89, roughness: 0.13 }),
  cyan: glow(0x8bd4ed, 3.2),
  lit: glow(0xe6f6ff, 3.42),
  heat: glow(0xffa151, 3.24),
  hot: glow(0xff4b1e, 2.8),
}
export class Kit extends Parts {
  pill(m: T.Material, p: V, size: V, rad = 0.012, rot: V = origin) {
    this.box(m, p, size, rot, rad)
  }
  ball(m: T.Material, p: V, r: V, w = 20, h = 16) {
    this.add(new T.SphereGeometry(1, w, h), m, p, origin, r)
  }
  ring(m: T.Material, p: V, r: number, t: number, rot: V = [Math.PI / 2, 0, 0], n = 26) {
    this.add(new T.TorusGeometry(r, t, 6, n), m, p, rot)
  }
  pipe(m: T.Material, path: V[], r: number, n = 9) {
    const curve = new T.CatmullRomCurve3(
      path.map((v) => vec(...v)),
      false,
      'centripetal',
    )
    this.add(new T.TubeGeometry(curve, path.length * 4, r, n, false), m, origin)
  }
  bolt(p: V, r = 0.014, d = 0.012, m: T.Material = mat.metallic) {
    this.add(new T.CylinderGeometry(r, r, d, 6), m, p, [Math.PI / 2, 0, 0])
  }
}
