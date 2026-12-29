// Map coordinates are metres of arc from the park, then metres along the
// ship (+ towards the stern). The reference sheet wraps at its side edges.
export const radius = 12000
export const length = 60000
export const circumference = 2 * Math.PI * radius
export const tau = 2 * Math.PI
// The park and the east jetty share the same tangent frame as R04.
export const liftZ = 47
export const liftHalfDepth = 2
export const platformZ = liftZ + liftHalfDepth + 10.7
export const lakeLiftX = 269.5
export const axialLines = Array.from({ length: 8 }, (_, i) => (circumference * (i - 3.6)) / 8)
export const rings = [-25000, -17000, -9000, -platformZ - 2.67, 9000, 17000, 25000]
export const interchanges = axialLines.flatMap((s) => rings.map((a) => ({ s, a })))
export const berths = Array.from({ length: 12 }, (_, i) => ((i - 5.5) * circumference) / 12)
export const atArc = (s: number) => s - Math.floor(s / circumference + 0.5) * circumference
export function point(s: number, a: number, h = 0): [number, number, number] {
  const theta = s / radius
  return [(radius - h) * Math.sin(theta), radius - (radius - h) * Math.cos(theta), -a]
}
export function mapUV(s: number, a: number) {
  return [atArc(s) / circumference + 0.5, a / length + 0.5] as const
}
export function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
export type District = { name: string; s: number; a: number; size: number }
const pins: [string, number, number, number][] = [
  ['舰首运动公园', -34, -25.7, 2.6],
  ['港务商务区', -15.6, -23.6, 3.8],
  ['舰首入港大厅', 3.4, -25, 4.1],
  ['生物科研园', 19.3, -23.5, 3.3],
  ['舰队总医院', -25.4, -15.8, 4.3],
  ['港北老城', -3.6, -13.8, 4.6],
  ['联合大学城', 12.7, -16.1, 4.6],
  ['地球文化博物馆', 24.5, -17.7, 3.2],
  ['自然历史博物馆', 20.8, -15.9, 1.6],
  ['南湖新城', -17, -5.8, 3.7],
  ['剧院广场', -4.4, -4.1, 3.6],
  ['河岸社区', 19, -7.9, 2.5],
  ['启航老城', 31.7, -7.9, 4.6],
  ['对岸艺术中心', -37.68, 0.2, 3.6],
  ['中央公园与议政厅', 0, 0, 4.8],
  ['市民体育公园', 12.8, -0.8, 3.6],
  ['中央商务区', 3.3, 2.2, 5.4],
  ['医学园区', -24.8, 4.2, 3.4],
  ['商业娱乐中心', -9.5, 6.1, 4.8],
  ['蓝星海洋馆', -13.2, 8.1, 1.6],
  ['滨湖社区', -15, 10.2, 2.7],
  ['东部商务区', -5, 9.3, 4.1],
  ['罗摩植物园', 20.7, 4.2, 1.6],
  ['动物园', 24.6, 7.2, 1.5],
  ['生态研究院', 22, 8.2, 2.7],
  ['物种保存中心', 27.4, 11.2, 2.8],
  ['北岸社区', 33.9, 8, 3.4],
  ['材料研究所', -34.4, 16.2, 3.8],
  ['疗养社区', -25.1, 16.5, 2.6],
  ['罗摩号军事学院', 3.5, 16.4, 4.3],
  ['环城体育中心', 15.5, 16.7, 4.4],
  ['康复中心', -24.2, 24, 3.9],
  ['舰尾换乘区', -4.8, 25.9, 4.1],
  ['花园住宅区', 6.5, 25.3, 3.8],
  ['工程学院', 31, 25.6, 4.2],
]
export const districts: District[] = pins.map(([name, s, a, size]) => ({
  name,
  s: s * 1000,
  a: a * 1000,
  size: size * 1000,
}))
export function density(s: number, a: number) {
  let d = 0
  for (const p of districts) {
    const x = atArc(s - p.s) / p.size,
      y = (a - p.a) / p.size
    d = Math.max(d, 1 - x * x - y * y)
  }
  return d
}
export function river(a: number, side: number) {
  return (
    side * 20500 +
    1700 * Math.sin(a / 5600 + side * 1.1) +
    670 * Math.sin(a / 1800) +
    200 * Math.sin(a / 680)
  )
}
export const fountainZ = -28
export const waterX = 178
export const quayOffset = 135,
  quayWidth = 5.2,
  quayTop = 0.0745
export const quayEdge = waterX - quayOffset - quayWidth / 2
export const sideWalk = 14.75
export const mainView = { eye: [0, 1.74, 36.93], target: [0, 11.22, fountainZ], fov: 54 } as const
export const memorialGrid = {
  columns: 5,
  rows: 10,
  startX: 2.12,
  startZ: 28,
  columnPitch: 1.19,
  rowPitch: 3.35,
  halfWidth: 0.239,
  halfDepth: 0.074,
  height: 0.897,
}
export const memorials = [-1, 1].flatMap((sign) =>
  Array.from({ length: memorialGrid.rows }, (_, i) =>
    Array.from({ length: memorialGrid.columns }, (_, j) => ({
      x: sign * (memorialGrid.startX + memorialGrid.columnPitch * j),
      z: memorialGrid.startZ - i * memorialGrid.rowPitch,
    })),
  ).flat(),
)
export const cells = Array.from({ length: 100 }, (_, i) => ({
  x: ((i % 20) - 9.5) * 2.05,
  y: -5.1 - Math.floor(i / 20) * 1.68,
  active: i < 40,
}))
