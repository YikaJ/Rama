import * as T from 'three'
import { atArc, point, radius } from '../plan.ts'
import { level, lines, route, locationAt, turnRadius, type Line, type Leg } from './network.ts'
import { schedule, ramp, stationSeconds } from './service.ts'

// Each departure occupies the next block. Both directions use separate
// tracks. A complete line timetable repeats without changing cars at a
// station or snapping a formation between the two ends of the cylinder.
export function timetable(line: Line) {
  let t = 0
  const blocks: { start: number; end: number; leg: Leg; motion: ReturnType<typeof schedule> }[] = []
  let leg = route(line, line.stops[0], 1)
  const n = line.ring ? line.stops.length : 2 * line.stops.length - 2
  for (let i = 0; i < n; i++) {
    const motion = schedule(leg.distance),
      end = t + motion.duration + stationSeconds
    blocks.push({ start: t, end, leg, motion })
    t = end
    leg = route(line, leg.end, leg.dir)
  }
  return {
    duration: t,
    departure(stop: Leg['start']) {
      return blocks.find((b) => b.leg.start === stop)?.start ?? 0
    },
    at(time: number) {
      const phase = T.MathUtils.euclideanModulo(time, t)
      const b = blocks.find((x) => phase < x.end) ?? blocks[0]
      const state = b.motion.sample(phase - b.start)
      const p = locationAt(b.leg, state.distance)
      const terminal = !line.ring && (b.leg.end === line.stops[0] || b.leg.end === line.stops.at(-1))
      const lane = terminal ? 1 - 2 * ramp((phase - b.start - b.motion.duration) / stationSeconds) : 1
      return {
        ...p,
        dir: b.leg.dir * lane,
        speed: state.speed,
        next: b.leg.end,
        leg: b.leg,
        dwell: phase - b.start - b.motion.duration,
      }
    },
  }
}

// Both the atlas and the passing train sample this clock. Align one R04
// return service with the opening minutes at the lake.
function services(line: Line) {
  const times = timetable(line)
  const park = line.stops.find((s) => s.id === 'park')
  const n = line.ring ? 12 : 8
  const headway = times.duration / n
  const reverseStart = park ? times.departure(park) + 38 : headway * 0.27
  const result = []
  for (let i = 0; i < n; i++) {
    result.push({ line, times, offset: i * headway, reverse: false })
    if (line.ring) result.push({ line, times, offset: i * headway + reverseStart, reverse: true })
  }
  return result
}

export function opposingTraffic(line: Line) {
  const fleet = services(line)
  return (time: number, station: number, direction: number) => {
    for (const { times, offset, reverse } of fleet) {
      if (line.ring && reverse !== (direction === 1)) continue
      const sample = times.at(offset + (reverse ? -time : time))
      if (!line.ring && sample.dir * direction >= 0) continue
      const x = line.ring ? atArc(sample.s - station / turnRadius) * turnRadius : sample.a - station
      if (Math.abs(x) >= 1230) continue
      const leg = reverse ? route(line, sample.leg.end, -1) : sample.leg
      const wait = sample.dwell < 0 ? -1 : reverse ? stationSeconds - sample.dwell : sample.dwell
      return {
        x,
        leg,
        door: ramp(wait / 1.38) * ramp((stationSeconds - wait) / 1.38),
        warning: wait > stationSeconds - 3,
      }
    }
  }
}

export function districtTransit(parent: T.Group, active?: Line) {
  const fleet = lines.flatMap(services)
  const skin = new T.MeshLambertMaterial()
  skin.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 shellP;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n shellP=position;')
    s.fragmentShader =
      'varying vec3 shellP;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   float gap=step(.457,abs(fract(4.*shellP.x)-.5));
   float pane=step(abs(shellP.y-.035),.25);
   diffuseColor.rgb=mix(vec3(.86,.89,.83),vec3(.036,.203,.26),pane);
   diffuseColor.rgb*=1.-gap*.69;
   diffuseColor.rgb+=vec3(.68,.46,.21)*pane*step(.45,fract(shellP.x*42.));
   `,
      )
  }
  const cars = new T.InstancedMesh(new T.BoxGeometry(), skin, fleet.length)
  cars.name = 'Rama • bidirectional rail services'
  cars.frustumCulled = false
  cars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const marker = new T.Object3D()
  marker.scale.set(67.2, 3.19, 3.34)
  parent.add(cars)
  let last = -1
  return (t: number, eye?: T.Vector3) => {
    if (t === last && !eye) return
    last = t
    let n = 0
    fleet.forEach(({ line, times, offset, reverse }) => {
      const sample = times.at(offset + (reverse ? -t : t))
      const direction = reverse ? -1 : sample.dir
      const offsetS = line.ring ? 0 : direction * 2.67
      const offsetA = line.ring ? direction * 2.67 : 0
      const s = sample.s + offsetS
      marker.position.set(...point(s, sample.a + offsetA, level(line) + 1.34))
      // The active line has full trainsets in its close corridor.
      if (line === active && eye && marker.position.distanceToSquared(eye) < 1230 ** 2) return
      marker.rotation.set(0, line.ring ? 0 : Math.PI / 2, s / radius, 'ZXY')
      marker.updateMatrix()
      cars.setMatrixAt(n++, marker.matrix)
    })
    cars.count = n
    cars.instanceMatrix.needsUpdate = true
  }
}
