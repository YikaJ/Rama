import type { ExpressPath } from './grid.ts'
import { axialLines, atArc, districts, interchanges, lakeLiftX, radius, rings } from '../plan.ts'

export type Stop = {
  id: string
  name: string
  en: string
  s: number
  a: number
  ring: number
  axial: number
  zone?: number
  port?: boolean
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

// These are junctions. A district entrance has its own surveyed platform
// off the main line and must not share its name with a more distant hub.
const names = [
  '西体育路 西港口岸 港务大道 舰首西厅 入港东路 舰首东厅 科研东街 远航码头',
  '西岸花园 医院北街 港务南街 港北广场 学院路 大学东路 博物馆路 文化东门',
  '日晷广场 医疗中心 南湖北路 剧院北街 启航广场 河岸西路 云泉公园 启航北门',
  '艺术大道 跨河西街 西环花园 中央西区 中央东区 市民广场 绿色长廊 东岸天街',
  '西岸社区 医学南路 海洋大道 商务北路 动力广场 花园东路 生态大道 物种东路',
  '材料南街 疗养南路 滨湖大道 中轴学院 军校东路 环城南路 青年广场 北岸南路',
  '舰尾西岸 康复南路 西城总站 舰尾中街 花园南路 星河公园 工程西路 舰尾东岸',
].map((row) => row.split(' '))
const english = [
  'West Arena Rd|West Port|Port Avenue|West Terminal|Arrivals East|East Terminal|Science East|Voyage Pier',
  'West Gardens|Hospital North|Harbour South|Harbour Sq|Academy Rd|University East|Museum Rd|Culture East',
  'Sundial|Medical Center|Lake North|Theatre North|Pioneer Sq|River West|Cloud Springs|Pioneer Gate',
  'Arts Avenue|West River|West Ring|Central West|Central East|Civic Plaza|Greenway|East Bank',
  'West District|Medical Rd|Ocean Ave|Commerce North|Power Plaza|Garden Rd|Ecology Ave|Reserve East',
  'Materials South|Resort South|Lakeside Ave|Axis Academy|Cadet East|Ring South|Youth Plaza|North Shore Rd',
  'Aft West|Rehab South|West Terminal|Aft Central|Garden South|Galaxy Park|Engineering West|Aft East',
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
export type Leg = {
  line: Line
  start: Stop
  end: Stop
  dir: Direction
  ds: number
  da: number
  distance: number
  path?: ExpressPath
  facing?: Direction
}
export function route(line: Line, start: Stop, step: Direction): Leg {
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
export function locationAt(leg: Leg, d: number): { s: number; a: number; h: number; yaw?: number } {
  if (leg.path) return leg.path.at(d)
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
  if (leg.path) return leg.start === leg.end ? '环游' : '直达'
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
