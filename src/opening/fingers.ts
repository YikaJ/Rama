import * as T from 'three'
import { stock, vec } from './fabric'
import { clamp } from './sequence'

// The glove stays stitched across both finger joints. A single skin uses a
// darker gripping surface and a light seam on the back of each finger.
const sides = 14,
  steps = 24,
  ring = sides * (steps + 1)
const cloth = [0x343637, 0xd5cdbb].map((color) => {
  const m = stock(color, 'fabric', 0.034, 0.86, true)
  m.vertexColors = true
  return m
})
export function digits(white: boolean, side: number) {
  const geo = new T.BufferGeometry()
  const N = ring * 5
  const position = new T.BufferAttribute(new Float32Array(N * 3), 3).setUsage(T.DynamicDrawUsage)
  const color = new T.BufferAttribute(new Float32Array(N * 3), 3)
  const uv = new T.BufferAttribute(new Float32Array(N * 2), 2)
  const index: number[] = []
  for (let f = 0; f < 5; f++)
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j < sides; j++) {
        const k = f * ring + i * sides + j,
          a = (j * 2 * Math.PI) / sides
        const seam = Math.pow(Math.abs(Math.sin(a)), 14)
        const cushion = T.MathUtils.smoothstep(-Math.cos(a), -0.05, 0.62)
        const gusset = i === 8 || i === 16 ? 0.68 : i === 7 || i === 15 ? 0.84 : 1
        const shade = (1 - 0.48 * cushion - 0.217 * seam) * gusset * (i === 19 || i === 6 ? 0.83 : 1)
        color.setXYZ(k, shade * 0.975, shade, shade * (1 - 0.11 * cushion))
        uv.setXY(k, (j / sides) * 0.105 + f * 0.049, (i / steps) * 0.115)
        if (i) {
          const b = f * ring + i * sides + ((j + 1) % sides)
          index.push(k - sides, b - sides, k, b - sides, b, k)
        }
      }
  geo.setIndex(index)
  geo.setAttribute('position', position)
  geo.setAttribute('uv', uv)
  geo.setAttribute('color', color)
  const mesh = new T.Mesh(geo, cloth[Number(white)])
  mesh.name = 'Quilted EVA glove'
  mesh.castShadow = mesh.receiveShadow = true
  geo.boundingSphere = new T.Sphere(vec(), 0.246)
  const nodes = Array.from({ length: 4 }, () => vec())
  const curve = new T.CatmullRomCurve3(nodes, false, 'centripetal')
  const centres = Array.from({ length: steps + 1 }, () => vec())
  const axis = vec(),
    n = vec(),
    b = vec(),
    p = vec(),
    tip = vec()
  let last = -1
  function close(amount: number, pointing = 0, cord = 0, clasp = 0) {
    const key =
      Math.round(clamp(amount) * 255) +
      256 * Math.round(pointing * 255) +
      65536 * Math.round(cord * 255) +
      16777216 * Math.round(clasp * 255)
    if (key === last) return
    last = key
    for (let f = 0; f < 5; f++) {
      const thumb = f === 4
      const curl = clamp(T.MathUtils.lerp(amount, f === 0 ? 0.023 : thumb ? 0.457 : 0.86, pointing))
      const spread = (f - 1.5) * side
      const rootZ = 0.049 - (0.005 + 0.005 * cord) * curl
      nodes[0].set(
        thumb ? -side * 0.048 : spread * 0.031,
        thumb ? -0.042 : 0.037 - (0.022 + 0.018 * cord) * curl,
        thumb ? 0.051 : rootZ,
      )
      for (let j = 0; j < 3; j++) {
        const next = nodes[j + 1]
        if (thumb) {
          next.set(
            -side * [0.073, 0.101, 0.121][j],
            [-0.048, -0.022, 0.008][j],
            [0.041, 0.018, -0.006][j],
          )
          next.lerp(
            p.set(
              -side * [0.078, 0.071, 0.038][j],
              [-0.048, -0.04, -0.015][j],
              [0.015, -0.018, -0.047 + cord * 0.009][j],
            ),
            curl,
          )
        } else {
          const bend = [0.843 + 0.031 * cord, 1.79 - 0.047 * cord, 2.572 + 0.338 * cord][j]
          const pitch = -T.MathUtils.lerp(0.081 + 0.087 * j, bend, curl)
          const yaw = -spread * (0.116 - 0.112 * curl)
          const len = [0.044, 0.035, 0.031][j] * [1.02, 1.068, 0.984, 0.884][f]
          next.set(-Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch))
          next.multiplyScalar(len).add(nodes[j])
        }
      }
      if (clasp) {
        // The wrist restraint is much wider than a rung. Wrap along its
        // exterior, with the thumb in opposition on the near side.
        for (let j = 0; j < 4; j++) {
          const angle = thumb
            ? [-0.46, -0.824, -1.15, -1.39][j]
            : [0.197, 0.584, 0.927, 1.211][j] * [0.978, 1.053, 0.95, 0.776][f]
          const r = [0.118, 0.114, 0.112, 0.109][j] + 0.002 * Math.abs(spread)
          const x = thumb
            ? [-0.051, -0.065, -0.059, -0.046][j]
            : spread * (0.0318 + j * 0.00081) + Math.sin(j * 0.932) * 0.0042 * (f - 1)
          nodes[j].lerp(p.set(x, Math.sin(angle) * r, r * Math.cos(angle) - 0.078), clasp)
        }
      }
      for (let i = 0; i <= steps; i++) curve.getPoint(i / steps, centres[i])
      const radius = thumb ? 0.0195 : f === 3 ? 0.0148 : 0.0167
      for (let i = 0; i <= steps; i++) {
        const centre = centres[i]
        axis.subVectors(centres[Math.min(i + 1, steps)], centres[Math.max(i - 1, 0)]).normalize()
        if (i === 0) n.set(0, 0, 1)
        n.addScaledVector(axis, -axis.dot(n)).normalize()
        b.crossVectors(axis, n)
        const fold = i === 8 || i === 16 ? 0.943 : i === 7 || i === 15 ? 1.031 : 1
        const tipScale = Math.sqrt(Math.max(0.001, 1 - clamp((i - steps + 3) / 3) ** 2))
        const r = radius * (1 - (0.135 * i) / steps) * fold * tipScale
        for (let j = 0; j < sides; j++) {
          const a = (j * Math.PI * 2) / sides
          const flat = Math.cos(a)
          p.copy(centre)
            .addScaledVector(n, r * flat * (flat < 0 ? 0.934 : 1.03))
            .addScaledVector(b, r * Math.sin(a))
          position.setXYZ(f * ring + i * sides + j, p.x, p.y, p.z)
        }
      }
      if (f === 0) tip.copy(nodes[3])
    }
    position.needsUpdate = true
    geo.computeVertexNormals()
  }
  close(0)
  return { mesh, close, tip }
}
