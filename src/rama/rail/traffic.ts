import * as T from 'three'
import { point, radius } from '../plan.ts'
import { level, lines, route, locationAt, type Line, type Leg } from './network.ts'
import { schedule, ramp } from './service.ts'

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
      end = t + motion.duration + 17
    blocks.push({ start: t, end, leg, motion })
    t = end
    leg = route(line, leg.end, leg.dir)
  }
  return {
    duration: t,
    at(time: number) {
      const phase = T.MathUtils.euclideanModulo(time, t)
      const b = blocks.find((x) => phase < x.end) ?? blocks[0]
      const state = b.motion.sample(phase - b.start)
      const p = locationAt(b.leg, state.distance)
      const terminal = !line.ring && (b.leg.end === line.stops[0] || b.leg.end === line.stops.at(-1))
      const lane = terminal ? 1 - 2 * ramp((phase - b.start - b.motion.duration) / 17) : 1
      return { ...p, dir: b.leg.dir * lane, speed: state.speed }
    },
  }
}

export function districtTransit(parent: T.Group, omit?: Line) {
  const fleet = lines
    .filter((line) => line !== omit)
    .flatMap((line) => {
      const times = timetable(line)
      const n = line.ring ? 6 : 8
      const trains = []
      for (let i = 0; i < n; i++) {
        trains.push({ line, times, offset: (i * times.duration) / n, reverse: false })
        if (line.ring)
          trains.push({ line, times, offset: ((i + 0.27) * times.duration) / n, reverse: true })
      }
      return trains
    })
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
  return (t: number) => {
    if (t === last) return
    last = t
    fleet.forEach(({ line, times, offset, reverse }, i) => {
      const sample = times.at(offset + (reverse ? -t : t))
      const direction = reverse ? -1 : sample.dir
      const offsetS = line.ring ? 0 : direction * 2.67
      const offsetA = line.ring ? direction * 2.67 : 0
      const s = sample.s + offsetS
      marker.position.set(...point(s, sample.a + offsetA, level(line) + 1.34))
      marker.rotation.set(0, line.ring ? 0 : Math.PI / 2, s / radius, 'ZXY')
      marker.updateMatrix()
      cars.setMatrixAt(i, marker.matrix)
    })
    cars.instanceMatrix.needsUpdate = true
  }
}
