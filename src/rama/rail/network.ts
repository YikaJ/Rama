import { axialLines, atArc, districts, interchanges, lakeLiftX, radius, rings } from '../plan.ts'

export type Stop = {
  id: string
  name: string
  en: string
  s: number
  a: number
  ring: number
  axial: number
}
export type Line = { id: string; number: number; ring: boolean; tint: string; stops: Stop[] }
export type Direction = 1 | -1
export const digits = (n: number) => String(n).padStart(2, '0')
export const ringHeight = 34,
  axialHeight = 59
export const railRadius = radius - ringHeight
export const turnRadius = railRadius / radius
// Both landing centres lie on the same level park deck (a chord).
// Stations are surveyed on that deck; timetables measure the longer arc.
export const parkHalfAngle = Math.asin(lakeLiftX / (2 * railRadius))
export const parkArc = 2 * railRadius * parkHalfAngle
export const ringLength = 2 * Math.PI * railRadius
export const bayCount = Math.round(ringLength / 28)
export const bayLength = ringLength / bayCount

// Project the tangent origin onto the park's X axis. This coordinate stays
// bounded and continuous at the border of the unrolled planning sheet.
export function deckX(distance: number) {
  return lakeLiftX / 2 + railRadius * Math.sin(distance / railRadius - parkHalfAngle)
}

// Columns and rows use the actual junctions in plan.ts. Each name pairs
// with one interchange, even if several stations serve the same district.
const names = [
  '舰首运动公园 西港口岸 港务商务区 舰首西厅 舰首入港大厅 舰首东厅 生物科研园 远航码头',
  '西岸花园 舰队总医院 港务南街 港北老城 学院路 联合大学城 自然历史博物馆 地球文化博物馆',
  '日晷广场 医疗中心 南湖新城 剧院广场 启航广场 河岸社区 云泉公园 启航老城',
  '对岸艺术中心 跨河西街 西环花园 中央西区 中央商务区 市民体育公园 绿色长廊 东岸天街',
  '西岸社区 医学园区 蓝星海洋馆 东部商务区 动力广场 花园东路 生态研究院 物种保存中心',
  '材料研究所 疗养社区 滨湖社区 中轴学院 罗摩号军事学院 环城体育中心 青年广场 北岸社区',
  '舰尾西岸 康复中心 西城总站 舰尾换乘区 花园住宅区 星河公园 工程学院 舰尾东岸',
].map((row) => row.split(' '))
const english = [
  'Bow Sports|West Port|Port Exchange|West Terminal|Arrivals Hall|East Terminal|Bioscience|Voyage Pier',
  'West Gardens|Fleet Hospital|Harbour South|Old Harbour|Academy Rd|University|Natural History|Earth Museum',
  'Sundial|Medical Center|South Lake|Theatre Square|Pioneer Sq|Riverside|Cloud Springs|Old Town',
  'Arts Center|West River|West Gardens|Central West|Business District|Sports Park|Greenway|East Bank',
  'West District|Medical Campus|Blue Aquarium|Eastern CBD|Power Plaza|Garden Rd|Ecology|Conservatory',
  'Materials Lab|Sanatorium|Lakeshore|Axis Academy|Rama Academy|Ring Stadium|Youth Plaza|North Shore',
  'Aft West|Rehab Center|West Terminal|Aft Junction|Garden Estate|Galaxy Park|Engineering|Aft East',
].map((row) => row.split('|'))

export const hubs: Stop[] = interchanges.map(({ s, a }) => {
  const ring = rings.indexOf(a),
    axial = axialLines.indexOf(s)
  return {
    id: 'R' + digits(ring + 1) + 'L' + digits(axial + 1),
    name: names[ring][axial],
    en: english[ring][axial],
    s,
    a,
    ring,
    axial,
  }
})
export const parkStops: Stop[] = [
  { id: 'council', name: '议政厅', en: 'Council Hall', s: -510, a: rings[3], ring: 3, axial: -1 },
  { id: 'park', name: '中央公园', en: 'Central Park', s: 0, a: rings[3], ring: 3, axial: -1 },
  {
    id: 'lake',
    name: '调蓄湖',
    en: 'Reservoir',
    s: parkArc / turnRadius,
    a: rings[3],
    ring: 3,
    axial: -1,
  },
]
const stops = [...hubs, ...parkStops]
export const ringLines: Line[] = rings.map((_, i) => ({
  id: 'R' + digits(i + 1),
  number: i + 1,
  ring: true,
  tint: ['#98aeee', '#69ded8', '#f5a384', '#f5c56a', '#98cc86', '#d6a3dd', '#9fb7e2'][i],
  stops: stops.filter((k) => k.ring === i).sort((l, r) => l.s - r.s),
}))
export const longLines: Line[] = axialLines.map((_, i) => ({
  id: 'L' + digits(i + 1),
  number: i + 1,
  ring: false,
  tint: ['#72c8d8', '#efbb92', '#b09eda', '#eb8893', '#77dccf', '#bdd57e', '#9dadda', '#e2b3bd'][i],
  stops: hubs.filter((k) => k.axial === i).sort((l, r) => l.a - r.a),
}))
export const lines = [...ringLines, ...longLines]
export const level = (line: Line) => (line.ring ? ringHeight : axialHeight)
export function interchange(line: Line, stop: Stop): Line | undefined {
  return line.ring ? longLines[stop.axial] : ringLines[stop.ring]
}
export function route(line: Line, start: Stop, step: Direction) {
  const n = line.stops.length
  const index = line.stops.indexOf(start)
  if (index < 0) throw Error('Unknown stop on ' + line.id)
  const dir: Direction =
    !line.ring && (index + step < 0 || index + step >= n) ? (step === 1 ? -1 : 1) : step
  const end = line.stops[(index + dir + n) % n]
  const ds = line.ring ? atArc(end.s - start.s) : 0
  const da = end.a - start.a
  const distance = line.ring ? Math.abs(ds) * turnRadius : Math.abs(da)
  return { line, start, end, dir, ds, da, distance }
}
export type Leg = ReturnType<typeof route>
// Select the shortest ride on the line already under the passenger's feet.
// Reusing the real segment lengths also handles the three short park stops.
export function directRide(current: Leg, destination: Stop) {
  const { line, start } = current
  if (destination === start || !line.stops.includes(destination)) return
  const dir: Direction =
    (line.ring ? atArc(destination.s - start.s) : destination.a - start.a) > 0 ? 1 : -1
  const first = route(line, start, dir)
  let via = first,
    count = 1
  while (via.end !== destination && count < line.stops.length) {
    via = route(line, via.end, dir)
    count++
  }
  return { first, count }
}
export function itinerary(query: URLSearchParams) {
  const line = lines.find((k) => k.id === query.get('line')) ?? ringLines[3]
  const stop =
    line.stops.find((k) => k.id === query.get('stop')) ??
    (line === ringLines[3] ? parkStops[1] : line.stops[0])
  return route(line, stop, query.get('dir') === '-1' ? -1 : 1)
}
export function linkFor(leg: Leg) {
  return '/rama?view=rail&line=' + leg.line.id + '&stop=' + leg.start.id + '&dir=' + leg.dir
}
export function locationAt(leg: Leg, d: number) {
  const u = Math.max(0, Math.min(1, d / leg.distance))
  if (u === 1) return { s: leg.end.s, a: leg.end.a, h: level(leg.line) }
  return { s: atArc(leg.start.s + leg.ds * u), a: leg.start.a + leg.da * u, h: level(leg.line) }
}
export function exitsAt(k: Stop) {
  if (k.id === 'park') return { label: '中央公园', url: '/rama?view=walk&start=metro' }
  if (k.id === 'lake') return { label: '跨湖桥', url: '/rama?view=walk&start=lake' }
  if (k.id === 'council') return { label: '议政厅窗前', url: '/rama?view=office' }
  const distance = (p: (typeof districts)[number]) => Math.hypot(atArc(k.s - p.s), k.a - p.a)
  const zone = districts.reduce((best, p, i) => (distance(p) < distance(districts[best]) ? i : best), 0)
  return { label: '俯瞰' + districts[zone].name, url: '/rama?view=city&zone=' + zone }
}
export function labelOf(line: Line) {
  return line.ring ? '环线 ' + digits(line.number) : '纵线 ' + digits(line.number)
}
export function directionOf(leg: Leg) {
  return leg.line.ring ? (leg.dir === 1 ? '顺环' : '逆环') : leg.dir === 1 ? '往舰尾' : '往舰首'
}
export function nearestService(place: { s: number; a: number } | undefined, view: string) {
  if (!place) {
    const index = view === 'office' || view === 'tower' ? 0 : view === 'lake' || view === 'rose' ? 2 : 1
    return route(ringLines[3], parkStops[index], 1)
  }
  const separation = (stop: Stop) => Math.hypot(atArc(stop.s - place.s), stop.a - place.a)
  const closest = stops.reduce((best, candidate) =>
    separation(candidate) < separation(best) ? candidate : best,
  )
  return route(ringLines[closest.ring], closest, 1)
}
