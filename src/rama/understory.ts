import * as T from 'three'
import { Batch } from './kit'
import { windGLSL } from './wind'
import { random, tau } from './plan'
import { groundAt, plinthDistanceSq } from './grade'
import type { Quality } from '../quality'

// An individual bent blade at close range, then a ribbon of 40 blades,
// then only the scanned ground. Alpha coverage and root-to-tip shading are
// integrated into the mip chain. No full-screen shells or sorted quads.
function sward() {
  const r = random(244),
    w = 256,
    h = 144
  const field = new Uint8Array(w * h * 4)
  for (let i = 0; i < 71; i++) {
    const x = 0.06 * w + 0.88 * r() * w
    const length = (0.25 + 0.72 * r()) * h * (1 - 1.16 * Math.abs(x / w - 0.5))
    const lean = (r() - 0.49) * 92
    const twist = (r() - 0.5) * 62
    const width = 1.48 + r() * 2.17
    const hue = 0.839 + 0.149 * r()
    for (let y = 0; y < length; y++) {
      const u = y / length
      const mid = x + u * lean + u * u * twist
      const half = width * (1 - u ** 2) * 0.78 + 0.22
      for (let col = Math.max(0, Math.floor(mid - half)); col <= Math.min(w - 1, mid + half); col++) {
        const t = (col - mid) / half
        const k = 4 * (w * y + col)
        const a = Math.min(1, Math.max(0, (1 - Math.abs(t)) * 2.8))
        if (a * 255 < field[k + 3]) continue
        const light = (0.492 + 0.449 * u) * hue * (t < 0 ? 0.87 : 1)
        field[k] = Math.round(245 * light)
        field[k + 1] = Math.round(255 * light)
        field[k + 2] = Math.round(168 * light)
        field[k + 3] = Math.round(255 * a)
      }
    }
  }
  const map = new T.DataTexture(field, w, h)
  map.anisotropy = 4
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function understory(root: T.Group, quality: Quality, sway: { value: number }) {
  const r = random(562)
  const shape = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  const normal = shape.attributes.normal
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 0.94, 0.341)
  const herb = new T.MeshLambertMaterial({ map: sward(), alphaTest: 0.382, side: T.DoubleSide })
  herb.onBeforeCompile = (s) => {
    s.uniforms.weather = sway
    s.vertexShader =
      windGLSL +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 pos=instanceMatrix[3].xyz;
      float a=distance(cameraPosition,pos);
      float fade=1.-smoothstep(6.,15.,a);
      float wind=gustAt(pos)+.34*sin(pos.x*1.86+pos.z*.92+weather*1.64);
      transformed.x+=position.y*.052*wind*dot(normalize(instanceMatrix[0].xz),vec2(.86,.5));
      transformed.y*=fade;
    `,
      )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal=normalize(mat3(viewMatrix)*vec3(.02,1.,.041));',
    )
  }
  const strips: T.InstancedMesh[] = []
  const pose = new T.Color()
  const density = { ultra: 234, veryHigh: 195, high: 178, medium: 149, low: 95 }[quality]
  for (let ix = -2; ix < 2; ix++)
    for (let iz = -2; iz < 7; iz++) {
      const patch = new Batch(shape, herb)
      const width = 5.49,
        depth = 5.86
      for (let i = 0; i < width * depth * density; i++) {
        const x = (ix + r()) * width,
          z = (iz + r()) * depth
        if (z > 38.88) continue
        const contact = plinthDistanceSq(x, z)
        if (contact < 0.0036) continue
        const edge = T.MathUtils.smoothstep(Math.abs(x), 0.38, 2.73)
        const clump = 0.75 + 0.24 * Math.cos(2 * x + 0.74 * z) + 0.18 * Math.sin(4.16 * x - 5.13 * z)
        const bent = Math.min(1.38, 0.73 + 0.64 * r()) * (0.441 + edge * 0.56) * clump
        const rim = Math.exp(-contact * 6.3)
        const high = 0.022 + bent * 0.085 + 0.017 * rim
        const angle = r() * tau
        const warm = 0.201 + 0.028 * r() + 0.019 * clump
        pose.setHSL(warm, 0.37 + r() * 0.23, 0.395 + 0.051 * r() - 0.02 * clump)
        pose.multiplyScalar(1 - 0.42 * rim)
        patch.add(
          x,
          groundAt(x, z) - 0.003,
          z,
          0.061 + r() * 0.083,
          high,
          0.14,
          pose,
          angle,
          0.094 * (r() - 0.5),
          0.91 * (r() - 0.5),
        )
      }
      const strip = patch.build(root)
      strip.name = 'Grass cover'
      strip.receiveShadow = true
      strip.computeBoundingSphere()
      strips.push(strip)
    }
  return (eye?: T.Vector3) => {
    for (const strip of strips) {
      const bound = strip.boundingSphere!
      strip.visible = !eye || bound.center.distanceToSquared(eye) < (15.2 + bound.radius) ** 2
    }
  }
}
