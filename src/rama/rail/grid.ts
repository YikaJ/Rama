import { atArc, berths, districts, length, radius, rings } from '../plan.ts'
import {
  axialHeight,
  digits,
  hubs,
  itinerary,
  level,
  lines,
  longLines,
  parkStops,
  ringHeight,
  ringLength,
  turnRadius,
  ringLines,
  route,
  type Direction,
  type Leg,
  type Line,
  type Stop,
} from './network.ts'

// A platform on a local branch is distinct from a trunk junction. Both
// sides of the map and all boarding UIs use these same station identities.
export const districtStops: Stop[] = districts.map(({ s, a, name, en }, zone) => {
  if (s === 0 && a === 0) return parkStops[1]
  const ring = rings.reduce((best, x, i) => (Math.abs(x - a) < Math.abs(rings[best] - a) ? i : best), 0)
  return { id: 'D' + digits(zone + 1), name, en, s, a, ring, axial: -1, zone }
})
export const portStops: Stop[] = [-1, 1].flatMap((side) =>
  berths.map((s, i) => ({
    id: (side < 0 ? 'B' : 'T') + digits(i + 1),
    name: (side < 0 ? '舰首' : '舰尾') + digits(i + 1) + ' 号广场',
    en: (side < 0 ? 'Bow' : 'Aft') + ' Plaza ' + digits(i + 1),
    s,
    a: side * (length / 2 - 810),
    ring: side < 0 ? 0 : 6,
    axial: -1,
    port: true,
  })),
)
export const branches = [...districtStops.filter((k) => k.zone !== undefined), ...portStops]
export const stations = [...parkStops, ...hubs, ...branches]

type Pose = { s: number; a: number; h: number; yaw: number }
type Node = Pose & { line: Line; station?: Stop; out: Arc[] }
type Arc = { to: Node; fromDir: Direction; toDir: Direction; run: Run; reverse: boolean }
type Mark = Pose & { d: number }
export type Run = { points: Mark[]; length: number; kind: 'branch' | 'turn' | 'main' }
const tracks = new Map<Line, Node[]>(lines.map((l) => [l, []]))
const platforms = new Map<Stop, Node[]>()
const opposite = (d: Direction): Direction => (d === 1 ? -1 : 1)
const travel = (a: Pose, b: Pose) =>
  Math.hypot(atArc(b.s - a.s) * (1 - (a.h + b.h) / (2 * radius)), b.a - a.a, b.h - a.h)
const both = [-1, 1] as const
export const connections: Run[] = []

function node(line: Line, s: number, a: number, station?: Stop): Node {
  const n: Node = {
    s: atArc(s),
    a,
    h: level(line),
    yaw: line.ring ? 0 : Math.PI / 2,
    line,
    station,
    out: [],
  }
  if (station) {
    const arr = platforms.get(station) ?? []
    arr.push(n)
    platforms.set(station, arr)
  }
  if (!station || line.stops.includes(station)) tracks.get(line)!.push(n)
  return n
}

// The mesh, schematic, positioning and travel times all follow the same
// measured centre lines. Each arc can be traversed in either direction.
function connect(
  from: Node,
  to: Node,
  enter: Direction,
  leave: Direction,
  kind: Run['kind'],
  curve?: (u: number) => Pose,
) {
  const distance = travel(from, to)
  const n = curve ? Math.max(24, Math.ceil(distance / 28)) : 1
  const points: Mark[] = []
  let length = 0
  for (let i = 0; i <= n; i++) {
    const p = i === 0 ? from : i === n ? to : curve!(i / n)
    if (i) length += travel(points[i - 1], p)
    const sign = i === 0 ? enter : leave
    const yaw = i === 0 || i === n ? p.yaw + (sign === 1 ? 0 : Math.PI) : p.yaw
    points.push({ s: atArc(p.s), a: p.a, h: p.h, yaw, d: length })
  }
  const run = { points, length, kind }
  if (curve) connections.push(run)
  from.out.push({ to, fromDir: enter, toDir: leave, run, reverse: false })
  to.out.push({ to: from, fromDir: opposite(leave), toDir: opposite(enter), run, reverse: true })
}
for (const line of lines) for (const p of line.stops) node(line, p.s, p.a, p)

// Each two-level crossing has four curved switches. A cabin can take a
// turn without an intermediate stop, a discontinuous yaw or a deck jump.
const bend = 720
for (const hub of hubs) {
  const westEast = both.map((side) => node(ringLines[hub.ring], hub.s + side * bend, hub.a))
  const bowAft = both.map((side) => node(longLines[hub.axial], hub.s, hub.a + side * bend))
  for (const [i, dx] of both.entries())
    for (const [j, dy] of both.entries()) {
      connect(westEast[i], bowAft[j], opposite(dx), dy, 'turn', (u) => {
        const theta = (u * Math.PI) / 2
        const h = ringHeight + (axialHeight - ringHeight) * u * u * (3 - 2 * u)
        return {
          s: hub.s + dx * bend * (1 - Math.sin(theta)),
          a: hub.a + dy * bend * (1 - Math.cos(theta)),
          h,
          yaw: Math.atan2(dy * Math.sin(theta), -dx * Math.cos(theta) * (1 - h / radius)),
        }
      })
    }
}

// A car docked right over a junction has already passed its incoming
// switch. The two platform leads connect it to the crossing deck too.
function lead(from: Node, to: Node, dir: Direction, exit = dir) {
  const distance = travel(from, to)
  // Keep each complete platform and train on tangent track. Put the
  // change in yaw and height beyond the last door.
  const entry = from.station ? 94 : 0,
    leave = to.station ? 94 : 0
  const extend = (n: Node, d: number) => ({
    s: n.s + (n.line.ring ? d : 0),
    a: n.a + (n.line.ring ? 0 : d),
    h: n.h,
    yaw: n.yaw + (d < 0 ? Math.PI : 0),
  })
  const start = extend(from, entry * dir),
    finish = extend(to, -leave * exit)
  const dx = atArc(finish.s - start.s),
    dy = finish.a - start.a
  const run = Math.min(2400, travel(start, finish) * 0.42)
  connect(from, to, dir, exit, 'turn', (t) => {
    const along = t * distance
    if (along < entry) return extend(from, along * dir)
    if (distance - along < leave)
      return { ...extend(to, (along - distance) * exit), yaw: to.yaw + (exit === 1 ? 0 : Math.PI) }
    const u = (along - entry) / (distance - entry - leave)
    const smooth = u * u * (3 - 2 * u)
    const h = from.h + (to.h - from.h) * smooth
    const p = dir * run * 3 * u * (1 - u) * (1 - u),
      q = -exit * run * 3 * u * u * (1 - u)
    const dp = dir * run * 3 * (1 - u) * (1 - 3 * u),
      dq = exit * run * 3 * u * (3 * u - 2)
    const fan = !to.line.ring && dy * exit < 0 ? dir * 2600 : 0
    const ds =
      dx * 6 * u * (1 - u) +
      fan * 32 * u * (1 - u) * (1 - 2 * u) +
      (from.line.ring ? dp : 0) +
      (to.line.ring ? dq : 0)
    const da = dy * 6 * u * (1 - u) + (from.line.ring ? 0 : dp) + (to.line.ring ? 0 : dq)
    return {
      s:
        start.s +
        dx * smooth +
        fan * 16 * u * u * (1 - u) * (1 - u) +
        (from.line.ring ? p : 0) +
        (to.line.ring ? q : 0),
      a: start.a + dy * smooth + (from.line.ring ? 0 : p) + (to.line.ring ? 0 : q),
      h,
      yaw: Math.atan2(da, ds * (1 - h / radius)),
    }
  })
}
for (const hub of hubs) {
  const [r, l] = platforms.get(hub)!
  for (const sign of both) {
    lead(r, tracks.get(l.line)!.find((n) => n.a === hub.a + sign * bend)!, sign)
    lead(l, tracks.get(r.line)!.find((n) => n.s === hub.s + sign * bend)!, sign)
  }
}

// Through platforms have a level throat long enough for the 67 m consist.
// At the ends of each siding the first and second derivatives vanish.
for (const k of branches) {
  const line = ringLines[k.ring],
    a = rings[k.ring]
  const station = node(line, k.s, k.a, k)
  for (const dir of both) {
    // A short throat can join a nearby station directly.
    let span = 710 + Math.abs(k.a - a) * 0.59
    for (const p of line.stops) {
      const gap = dir * atArc(p.s - k.s)
      if (gap > Math.max(620, Math.abs(k.a - a) * 0.64) && gap < span) span = gap
    }
    const tap =
      tracks.get(line)!.find((n) => Math.abs(atArc(n.s - k.s - dir * span)) < 0.001) ??
      node(line, k.s + dir * span, a)
    connect(station, tap, dir, dir, 'branch', (t) => {
      const u = Math.max(0, (span * t - 112) / (span - 112))
      const f = u * u * u * (10 + u * (-15 + 6 * u))
      const slope = ((a - k.a) * 30 * u * u * (1 - u) ** 2) / (span - 112)
      return {
        s: k.s + dir * span * t,
        a: k.a + (a - k.a) * f,
        h: ringHeight,
        yaw: Math.atan2(slope, dir * (1 - ringHeight / radius)),
      }
    })
  }
}
// The nearest axial trunk also accepts each branch. At extreme ends
// the lead runs inwards only, leaving clearance to the end wall.
for (const k of branches) {
  const from = platforms.get(k)![0]
  const nearest = longLines.reduce((best, l) =>
    Math.abs(atArc(l.stops[0].s - k.s)) < Math.abs(atArc(best.stops[0].s - k.s)) ? l : best,
  )
  const s = nearest.stops[0].s
  const gap = atArc(s - k.s)
  for (const dir of both) {
    const a = k.a + dir * (885 + Math.abs(gap) * 0.58)
    if (Math.abs(a) > length / 2 - 520) continue
    const tap = tracks.get(nearest)!.find((n) => Math.abs(n.a - a) < 140) ?? node(nearest, s, a)
    lead(from, tap, gap > 0 ? 1 : -1, dir)
  }
}
// The express approaches leave the park beyond both lift platforms.
for (const side of both) {
  const tap = node(ringLines[3], side * 1380, rings[3])
  for (const along of both) {
    const line = longLines[side < 0 ? 3 : 4]
    const join = node(line, line.stops[0].s, rings[3] + along * 2500)
    lead(tap, join, side, along)
    const hub = line.stops[3 + along]
    for (const deck of platforms.get(hub)!) lead(tap, deck, side, side)
  }
}
for (const [line, nodes] of tracks) {
  nodes.sort((a, b) => (line.ring ? a.s - b.s : a.a - b.a))
  for (let i = 0; i < nodes.length - Number(!line.ring); i++)
    connect(nodes[i], nodes[(i + 1) % nodes.length], 1, 1, 'main')
}

type Step = {
  node: Node
  initial: Direction
  dir: Direction
  cost: number
  metres: number
  previous?: Step
  arc?: Arc
}
// Only two tangent states per switch. The cabin can run either end first,
// but must arrive on the same door side as the physical platform.
function search(origin: Node, sign: Direction) {
  const first: Step = { node: origin, initial: sign, dir: sign, cost: 0, metres: 0 }
  const best = [new Map<Node, Step>(), new Map<Node, Step>()]
  const slot = (dir: Direction) => best[+(dir > 0)]
  slot(sign).set(origin, first)
  const queue = [first]
  while (queue.length) {
    const current = queue.pop()!
    if (slot(current.dir).get(current.node) !== current) continue
    for (const arc of current.node.out) {
      if (arc.fromDir !== current.dir) continue
      // Cutting four corners should not beat staying on the same guideway.
      const cost = current.cost + arc.run.length + (arc.run.kind === 'turn' ? 920 : 0)
      const { to: node, toDir: dir } = arc
      if ((slot(dir).get(node)?.cost ?? Infinity) <= cost) continue
      const next = {
        node,
        dir,
        initial: sign,
        cost,
        metres: current.metres + arc.run.length,
        arc,
        previous: current,
      }
      slot(dir).set(node, next)
      let i = queue.length
      while (i > 0 && queue[i - 1].cost < cost) i--
      queue.splice(i, 0, next)
    }
  }
  return { best, sign }
}
let cached: { origin: Node; routes: ReturnType<typeof search>[] } | undefined
function solve(origin: Node, end: Stop, facing: Direction = 1) {
  if (cached?.origin !== origin) cached = { origin, routes: both.map((dir) => search(origin, dir)) }
  let best: Step | undefined
  for (const dest of platforms.get(end) ?? [])
    for (const routes of cached.routes) {
      for (const sign of both) {
        if (parkStops.includes(end) && routes.sign * facing !== sign) continue
        const candidate = routes.best[+(sign === 1)].get(dest)
        if (candidate && (!best || candidate.cost < best.cost)) best = candidate
      }
    }
  if (!best) throw Error('No rail path to ' + end.id)
  return best
}

// Where two close platforms would require a detour around a whole
// block, reserve a short through link. Compare both orientations before
// adding any geometry. Shorter links are considered first per platform.
for (const origin of [...platforms.values()].flat()) {
  const originStop = origin.station!
  if (parkStops.includes(originStop)) continue
  const near = stations.filter(
    (s) =>
      !parkStops.includes(s) &&
      s !== originStop &&
      Math.hypot(atArc(s.s - origin.s), s.a - origin.a) < 15600,
  )
  near.sort(
    (a, b) =>
      Math.hypot(atArc(a.s - origin.s), a.a - origin.a) -
      Math.hypot(atArc(b.s - origin.s), b.a - origin.a),
  )
  for (const target of near) {
    const end = platforms.get(target)![0]
    if (solve(origin, target).metres < 1.73 * travel(origin, end)) continue
    const ds = atArc(end.s - origin.s),
      da = end.a - origin.a
    const dir = origin.line.ring ? Math.sign(ds) : Math.sign(da)
    lead(origin, end, dir < 0 ? -1 : 1, ds < 0 ? -1 : 1)
    cached = undefined
  }
}
cached = undefined

function lower<T>(array: T[], value: number, read: (v: T) => number) {
  let lo = 0,
    hi = array.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (read(array[mid]) < value) lo = mid + 1
    else hi = mid
  }
  return lo
}

function pathTo(last: Step, dir: Direction) {
  const steps: Step[] = []
  for (let s: Step | undefined = last; s; s = s.previous) steps.push(s)
  steps.reverse()
  const via = steps.flatMap(({ node, metres }) =>
    node.station ? [{ stop: node.station, at: metres }] : [],
  )
  function at(metres: number): Pose {
    const d = Math.min(last.metres, Math.max(0, metres))
    const i = Math.max(
      1,
      lower(steps, d, (k) => k.metres),
    )
    const section = steps[i]
    const { run, reverse } = section.arc!
    const x = reverse ? section.metres - d : d - steps[i - 1].metres
    const k = Math.max(
      1,
      lower(run.points, x, (p) => p.d),
    )
    const l = run.points[k - 1],
      r = run.points[k]
    const u = Math.min(1, Math.max(0, (x - l.d) / (r.d - l.d)))
    const da = Math.atan2(Math.sin(r.yaw - l.yaw), Math.cos(r.yaw - l.yaw))
    return {
      s: atArc(l.s + atArc(r.s - l.s) * u),
      a: l.a + (r.a - l.a) * u,
      h: l.h + (r.h - l.h) * u,
      yaw: l.yaw + da * u + (reverse === (dir === 1) ? Math.PI : 0),
    }
  }
  function lineAt(d: number) {
    const i = Math.max(
      1,
      lower(steps, d, (k) => k.metres),
    )
    return steps[d * 2 < steps[i - 1].metres + steps[i].metres ? i - 1 : i].node.line
  }
  return {
    endLine: last.node.line,
    exit: dir === last.dir ? (1 as const) : (-1 as const),
    via,
    at,
    lineAt,
  }
}
export type ExpressPath = ReturnType<typeof pathTo>

export function dispatch(line: Line, from: Stop, end: Stop, facing: Direction = 1): Leg {
  const start = platforms.get(from)?.find((n) => n.line === line)
  if (!start || from === end) throw Error('Invalid dispatch ' + from.id + ' to ' + end.id)
  const last = solve(start, end, facing)
  const dir = facing === 1 ? last.initial : opposite(last.initial)
  return {
    line,
    start: from,
    end,
    dir,
    facing,
    distance: last.metres,
    ds: atArc(end.s - from.s),
    da: end.a - from.a,
    path: pathTo(last, dir),
  }
}

// A lap is the only non-empty trip with identical endpoints. Follow
// consecutive trunk blocks in their real order, including the map seam.
export function expressLap(line: Line, start: Stop, dir: Direction): Leg {
  if (!line.ring || !line.stops.includes(start)) throw Error('A lap starts on a ring platform')
  const via = [{ stop: start, at: 0 }]
  let length = 0
  let prev = start
  for (let i = 0; i < line.stops.length; i++) {
    const k = route(line, prev, dir)
    length += k.distance
    via.push({ stop: k.end, at: length })
    prev = k.end
  }
  const path: ExpressPath = {
    via,
    endLine: line,
    exit: 1,
    lineAt: () => line,
    at: (d) => ({
      s: atArc(start.s + (dir * Math.min(ringLength, Math.max(0, d))) / turnRadius),
      a: start.a,
      h: ringHeight,
      yaw: 0,
    }),
  }
  return {
    start,
    end: start,
    line,
    dir,
    distance: ringLength,
    path,
    ds: (dir * ringLength) / turnRadius,
    da: 0,
  }
}

export function standby(
  stop: Stop,
  line = ringLines[stop.ring],
  dir: Direction = 1,
  facing: Direction = 1,
): Leg {
  if (line.stops.includes(stop) && facing === 1) return route(line, stop, dir)
  return dispatch(line, stop, parkStops[1], facing)
}

export function boarding(query: URLSearchParams) {
  const local = branches.find((s) => s.id === query.get('stop'))
  return local ? standby(local) : itinerary(query)
}
