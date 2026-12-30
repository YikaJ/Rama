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
export type District = {
  name: string
  en: string
  s: number
  a: number
  size: number
  site: string
  label: [number, number]
}
// RAMA 03 pin centres, surveyed from the unrolled sheet to 0.1 km.
// Zone links are positional. Keep these entries in their published order.
const pins: [string, string, number, number, number, string, [number, number]][] = [
  ['舰首运动公园', 'Bow Sports Park', -34.4, -25.9, 2.6, '场馆看台', [151, 64]],
  ['港务商务区', 'Port Exchange', -15.6, -23.9, 3.8, '商务塔楼', [284, 122]],
  ['舰首入港大厅', 'Arrivals Hall', 3.2, -25.9, 4.1, '港区连廊', [666, 64]],
  ['生物科研园', 'Bioscience Park', 19.1, -23.9, 3.3, '生态温室', [765, 120]],
  ['舰队总医院', 'Fleet Hospital', -25, -15.9, 4.3, '庭院组团', [157, 202]],
  ['港北老城', 'Old Harbour', -3.6, -13.8, 4.6, '住宅街区', [567, 220]],
  ['联合大学城', 'University City', 12.7, -16, 4.6, '庭院组团', [674, 202]],
  ['地球文化博物馆', 'Earth Culture Museum', 24.5, -18, 3.2, '公共展厅', [962, 137]],
  ['自然历史博物馆', 'Natural History Museum', 20.8, -16, 1.6, '公共展厅', [922, 204]],
  ['南湖新城', 'South Lake', -17, -6, 3.7, '住宅街区', [270, 299]],
  ['剧院广场', 'Theatre Square', -6.2, -7.9, 3.6, '公共展厅', [419, 283]],
  ['河岸社区', 'Riverside', 19, -8, 2.5, '住宅街区', [867, 286]],
  ['启航老城', 'Pioneer Old Town', 31.6, -7.9, 4.6, '住宅街区', [965, 232]],
  ['对岸艺术中心', 'Far Bank Arts', -37.6, 0.2, 3.6, '公共展厅', [109, 317]],
  ['中央公园与议政厅', 'Central Park', 0, 0, 4.8, '中央公园', [551, 305]],
  ['市民体育公园', 'Civic Sports Park', 12.7, 0.1, 3.6, '场馆看台', [800, 316]],
  ['中央商务区', 'Business District', 3.3, 2.2, 5.4, '商务塔楼', [664, 383]],
  ['医学园区', 'Medical Campus', -24.8, 4, 3.4, '庭院组团', [161, 402]],
  ['商业娱乐中心', 'Entertainment District', -9.5, 6, 4.8, '商务塔楼', [371, 377]],
  ['蓝星海洋馆', 'Blue Planet Aquarium', -13.2, 8, 1.6, '海洋馆穹顶', [437, 433]],
  ['滨湖社区', 'Lakeshore', -15.1, 9.9, 2.7, '住宅街区', [299, 459]],
  ['东部商务区', 'Eastern CBD', -3.6, 12.2, 4.1, '商务塔楼', [565, 450]],
  ['罗摩植物园', 'Rama Botanic Gardens', 20.8, 3.5, 1.6, '生态温室', [797, 360]],
  ['动物园', 'Zoo', 24.5, 7, 1.5, '生态温室', [941, 392]],
  ['生态研究院', 'Ecology Institute', 22.1, 8, 2.7, '生态温室', [800, 404]],
  ['物种保存中心', 'Species Archive', 24.5, 12, 2.8, '生态温室', [964, 480]],
  ['北岸社区', 'North Shore', 33.9, 8, 3.4, '住宅街区', [1029, 442]],
  ['材料研究所', 'Materials Lab', -34.4, 15.9, 3.8, '庭院组团', [132, 531]],
  ['疗养社区', 'Sanatorium', -25, 16.2, 2.6, '住宅街区', [274, 529]],
  ['罗摩号军事学院', 'Rama Academy', 0, 15.9, 4.3, '庭院组团', [555, 535]],
  ['环城体育中心', 'Ring Stadium', 12.7, 16.1, 4.4, '场馆看台', [803, 528]],
  ['康复中心', 'Rehabilitation Centre', -25, 24.1, 3.9, '庭院组团', [275, 561]],
  ['舰尾换乘区', 'Aft Junction', -6.2, 26.2, 4.1, '港区连廊', [414, 611]],
  ['花园住宅区', 'Garden Estate', 5.8, 24, 3.8, '住宅街区', [720, 575]],
  ['工程学院', 'Engineering', 31.6, 24.1, 4.2, '庭院组团', [933, 606]],
]
export const districts: District[] = pins.map(([name, en, s, a, size, site, label]) => ({
  name,
  en,
  site,
  label,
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
