// Lengths in metres. Each chart projects onto a pair of local axes. Its
// interior samples are padded at both ends so filtering cannot cross seams.
export type Vec = [number, number, number]
export type Solid = { p: Vec; size: Vec; diffuse: Vec; radiance: Vec; faces: string }
export type Layout = {
  solids: Solid[]
  sun: Vec
  power: Vec
  sky: Vec
  origin: Vec
  spacing: Vec
  count: Vec
  density: number
}
export type Chart = {
  block: number
  axis: number
  sign: number
  u: number
  v: number
  x: number
  y: number
  w: number
  h: number
}

export function lightCharts(scene: Layout) {
  const charts: Chart[] = []
  scene.solids.forEach((b, block) => {
    for (const face of b.faces) {
      const axis = 'xyz'.indexOf(face.toLowerCase()),
        sign = face.toLowerCase() === face ? -1 : 1
      const u = axis === 0 ? 2 : 0,
        v = axis === 1 ? 2 : 1
      const dim = (n: number) => Math.max(2, Math.ceil(b.size[n] * scene.density))
      charts.push({ block, axis, sign, u, v, x: 0, y: 0, w: dim(u), h: dim(v) })
    }
  })
  charts.sort((a, b) => b.h - a.h || b.w - a.w)
  const width = Math.max(1024, ...charts.map((c) => c.w + 2))
  let x = 0,
    y = 0,
    line = 0
  for (const c of charts) {
    if (x + c.w + 2 > width) {
      y += line
      x = line = 0
    }
    c.x = x + 1
    c.y = y + 1
    x += c.w + 2
    line = Math.max(line, c.h + 2)
  }
  return { charts, width, height: y + line }
}

// FNV-1a is used only as a cache identifier for a scene revision.
export function lightingKey(scene: Layout) {
  let k = 2166136261
  // Browser trig implementations can differ in the last bit. Sub-micron
  // differences in planted locations are immaterial to a centimetre bake.
  const s = JSON.stringify(scene, (_, n) => (typeof n === 'number' ? Math.round(n * 1e5) : n))
  for (let i = 0; i < s.length; i++) k = Math.imul(k ^ s.charCodeAt(i), 16777619)
  return k >>> 0
}
