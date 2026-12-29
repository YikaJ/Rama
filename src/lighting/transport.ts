import * as T from 'three'
import { asset } from '../scene/paths.ts'
import { lightingKey, lightCharts, type Layout } from './layout.ts'

export function readBake(scene: Layout, b: Uint8Array) {
  const header = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const [version, signature, w, h, nx, ny, nz, samples, depth] = Array.from({ length: 9 }, (_, i) =>
    header.getUint32(i * 4, true),
  )
  const atlas = lightCharts(scene)
  if (
    version !== 0x474d4901 ||
    signature !== lightingKey(scene) ||
    atlas.width !== w ||
    atlas.height !== h ||
    scene.count.some((v, i) => v !== [nx, ny, nz][i]) ||
    b.length !== 36 + 4 * (w * h + 6 * nx * ny * nz)
  )
    throw Error('场景与光照缓存不一致，请运行 npm run bake:light')
  const surface = new T.DataTexture(b.subarray(36, 36 + w * h * 4), w, h)
  const volume = new T.Data3DTexture(b.subarray(36 + w * h * 4), nx, ny, nz * 6)
  for (const texture of [surface, volume]) {
    texture.magFilter = texture.minFilter = T.LinearFilter
    texture.needsUpdate = true
  }
  return { surface, volume, samples, depth, atlas, scene }
}
export type Bake = ReturnType<typeof readBake>
export async function loadBake(scene: Layout, file: string) {
  const r = await fetch(asset(file))
  if (!r.ok || !r.body) throw Error('光照数据加载失败 ' + r.status)
  const bytes = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  return readBake(scene, new Uint8Array(bytes))
}

export function irradianceUniforms(bake: Bake) {
  const { origin, spacing, count, sky } = bake.scene
  return {
    giMap: { value: bake.surface },
    giVolume: { value: bake.volume },
    giOrigin: { value: new T.Vector3(...origin) },
    giPitch: { value: new T.Vector3(...spacing) },
    giSize: { value: new T.Vector3(...count) },
    giSky: { value: new T.Vector3(...sky) },
    giGain: { value: 1 },
  }
}
// Probes are pre-integrated along the six signed cardinal directions.
// Blend in linear radiance. Direct sun is never in this term.
export const irradianceGLSL = `
uniform sampler2D giMap;
uniform highp sampler3D giVolume;
uniform vec3 giOrigin,giPitch,giSize,giSky;
uniform float giGain;
vec3 unpackGI(vec4 c){return giSky*c.a+4.*c.rgb*c.rgb*giGain;}
vec3 probeFace(vec3 uvw,float face){
 return unpackGI(texture(giVolume,vec3(uvw.xy,(uvw.z+face)/6.)));
}
vec3 sampleProbes(vec3 p,vec3 n){
 vec3 uvw=(clamp((p+n*.14-giOrigin)/giPitch,vec3(0.),giSize-1.)+.5)/giSize;
 vec3 a=vec3(1.,3.,5.)-step(vec3(0.),n);
 return probeFace(uvw,a.x)*n.x*n.x+probeFace(uvw,a.y)*n.y*n.y+probeFace(uvw,a.z)*n.z*n.z;
}`

// A face's physical U and V axes are also used by the C++ baker. Using
// positions instead of BoxGeometry UVs keeps opposing faces in register.
export function assignCharts(g: T.BufferGeometry, block: number, bake: Bake) {
  const { width, height, charts } = bake.atlas
  const size = bake.scene.solids[block].size
  const { position: p, normal: n } = g.attributes
  const lm = new T.BufferAttribute(new Float32Array(p.count * 2).fill(-1), 2)
  for (const c of charts) {
    if (c.block !== block) continue
    for (let i = 0; i < p.count; i++) {
      if (n.getComponent(i, c.axis) * c.sign < 0.53) continue
      const x = T.MathUtils.clamp((p.getComponent(i, c.u) / size[c.u] + 0.5) * c.w, 0.5, c.w - 0.5)
      const y = T.MathUtils.clamp((p.getComponent(i, c.v) / size[c.v] + 0.5) * c.h, 0.5, c.h - 0.5)
      lm.setXY(i, (c.x + x) / width, (c.y + y) / height)
    }
  }
  g.setAttribute('bakeUV', lm)
}
