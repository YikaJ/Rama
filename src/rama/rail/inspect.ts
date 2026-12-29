import * as T from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { point, radius, rings } from '../plan'
import { ringHeight, type Line } from './network'
import { sectionSize } from './ring'
import type { Cylinder } from '../hull'
import { timetable } from './traffic'

// Only the city atlas needs a legible trace at a distance of twenty
// kilometres. Read its centre rib from the actual closed track surface.
export function ringInspector(scene: Cylinder) {
  const position = scene.rails.geometry.getAttribute('position')
  const path: number[] = []
  const rib = (sectionSize - 1) / 2
  for (let i = rib; i < position.count; i += sectionSize)
    path.push(position.getX(i), position.getY(i), position.getZ(i))
  path.push(...path.slice(0, 3))
  const line = new Line2(
    new LineGeometry().setPositions(path),
    new LineMaterial({
      linewidth: 3,
      transparent: true,
      opacity: 0.96,
      fog: false,
      depthTest: false,
      depthWrite: false,
    }),
  )
  line.renderOrder = 20
  const pin = new T.PointsMaterial({
    size: 12,
    sizeAttenuation: false,
    transparent: true,
    fog: false,
    depthTest: false,
    depthWrite: false,
  })
  pin.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `
      float r=length(gl_PointCoord-.5);
      if(r>.5) discard;
      diffuseColor.rgb=mix(vec3(.009,.024,.038),diffuseColor.rgb,smoothstep(.21,.29,r));
    `,
    )
  }
  const stops = new T.Points(new T.BufferGeometry(), pin)
  stops.renderOrder = 21
  const train = new T.Points(
    new T.BufferGeometry().setFromPoints([new T.Vector3()]),
    new T.PointsMaterial({
      transparent: true,
      size: 30,
      sizeAttenuation: false,
      depthTest: false,
      depthWrite: false,
      fog: false,
    }),
  )
  train.material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `
       float d=length(gl_PointCoord-.5);
       if(d>.5)discard;
       diffuseColor=vec4(mix(vec3(2.),vec3(.04,.94,.91),smoothstep(.13,.18,d)),1.-smoothstep(.29,.5,d));
    `,
    )
  }
  train.renderOrder = 22
  const route = new T.Group()
  route.add(line, stops, train)
  scene.add(route)
  route.visible = false
  let service: ReturnType<typeof timetable>,
    from = 0
  function select(selected?: Line) {
    route.visible = !!selected
    if (!selected) return
    service = timetable(selected)
    from = service.departure(selected.stops.find((k) => k.id === 'park') ?? selected.stops[0])
    train.visible = false
    route.position.z = -rings[selected.number - 1]
    line.material.color.set(selected.tint)
    pin.color.set(selected.tint).multiplyScalar(1.56)
    stops.geometry.dispose()
    stops.geometry = new T.BufferGeometry().setFromPoints(
      selected.stops.map((s) => new T.Vector3(...point(s.s, 0, ringHeight))),
    )
    // Stand clear of the light shaft, on whichever side has room for
    // the whole ring within the field of view.
    const z = route.position.z
    return {
      eye: [-4750, radius + 2900, z + (z < 100 ? 22100 : -22100)] as [number, number, number],
      target: [0, radius + 350, z] as [number, number, number],
      fov: 76,
    }
  }
  function at(progress: number) {
    const instant = from + progress * service.duration
    const sample = service.at(instant)
    train.visible = true
    train.position.set(...point(sample.s, 0, ringHeight))
    return { instant, name: sample.next.name, moving: sample.speed > 0.01 }
  }
  return { select, at }
}
