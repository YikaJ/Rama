import * as T from 'three'
import { m, Parts, tau } from './parts'
import { bakeParts, lights, metal } from './trafficGeometry'
import { plumeGeometry, plumeMaterial } from './plasma'

// Kilometre-class supply ships hold station outside the 5 km rim. Their
// common velocity is subtracted from every world pose. Only formation
// corrections remain here, independent of the city's bearing.
const formation = [
  [-6470, 820, 2280, 1.0],
  [-3840, -1400, 5810, 0.72],
  [5630, -1730, 3850, 0.84],
  [6150, 245, -2310, 1.17],
  [2670, -1380, -6190, 0.75],
  [-4030, -1070, -5550, 0.91],
]

function supplyShip() {
  const p = new Parts()
  p.drum(m.dark, 0, 31, 714, 46, 12)
  p.drum(m.white, 311, 37, 149, 61, 12)
  p.drum(m.alloy, 381, 16, 49, 38, 12)
  p.drum(m.black, 339, 43, 17, 47, 12)
  p.drum(m.orange, 264, 53, 23, 58, 12)
  p.torus(m.ice, 333, 45, 2, 18)
  p.drum(m.grey, -238, 68, 88, 79, 12)
  for (const side of [-1, 1]) {
    p.strut(m.grey, [0, 248, 0], [side * 63, 192, 0], 15, 6)
    p.strut(m.grey, [0, -167, 0], [side * 74, -207, 0], 14, 6)
    p.box(m.dark, [side * 58, 2, 0], [33, 421, 43])
    for (let i = 0; i < 6; i++) {
      const y = 176 - i * 68
      p.box(i % 4 === 0 ? m.orange : m.ivory, [side * 58, y, 0], [42, 59, 75])
      p.box(m.grey, [side * 60, y, 0], [47, 7, 78])
      p.box(m.warm, [side * 79, y + 18, 0], [4, 4, 48])
    }
    p.box(m.alloy, [side * 117, -137, 0], [105, 12, 7])
    p.box(m.blue, [side * 144, -165, 0], [56, 154, 6])
    p.box(m.grey, [side * 173, -165, 0], [4, 158, 9])
    p.box(m.red, [side * 173, -245, 0], [4, 5, 6])
  }
  for (let j = 0; j < 3; j++)
    p.frame((tau * j) / 3, () => {
      p.strut(m.dark, [0, -236, 58], [0, -350, 58], 27, 12)
      p.strut(m.alloy, [0, -280, 58], [0, -313, 58], 31, 14)
      p.strut(m.ice, [0, -341, 58], [0, -350, 58], 25, 14)
    })
  return bakeParts(p)
}

export function convoy() {
  const group = new T.Group()
  group.name = 'convoy'
  const geometry = supplyShip()
  const fleet = new T.InstancedMesh(geometry.solid, metal, formation.length)
  const lamps = new T.InstancedMesh(geometry.lamps!, lights, formation.length)
  const plume = plumeMaterial()
  const jets = new T.InstancedMesh(plumeGeometry(), plume, formation.length * 3)
  const frame = new T.Matrix4(),
    nozzle = new T.Matrix4()
  const size = new T.Vector3()
  for (const mesh of [fleet, lamps, jets]) {
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.add(mesh)
  }
  function update(time: number) {
    plume.uniforms.time.value = time
    for (let i = 0; i < formation.length; i++) {
      const [x, y, z, s] = formation[i],
        phase = time * 0.033 + i * 1.92
      frame
        .makeRotationY(0.5 * i + 0.07 * Math.cos(phase))
        .scale(size.setScalar(s))
        .setPosition(
          x + 32 * Math.cos(phase),
          y + 124 * Math.sin(phase),
          z + 37 * Math.sin(0.7 * phase),
        )
      fleet.setMatrixAt(i, frame)
      lamps.setMatrixAt(i, frame)
      for (let j = 0; j < 3; j++) {
        const a = (tau * j) / 3
        nozzle
          .makeRotationX(Math.PI * 0.5)
          .scale(size.set(24, 24, 356 + 38 * Math.sin(phase * 1.8)))
          .setPosition(58 * Math.sin(a), -350, 58 * Math.cos(a))
          .premultiply(frame)
        jets.setMatrixAt(3 * i + j, nozzle)
      }
    }
    fleet.instanceMatrix.needsUpdate =
      lamps.instanceMatrix.needsUpdate =
      jets.instanceMatrix.needsUpdate =
        true
  }
  return {
    group,
    update,
    dispose() {
      group.removeFromParent()
      for (const mesh of [fleet, lamps, jets]) {
        mesh.dispose()
        mesh.geometry.dispose()
      }
      plume.dispose()
    },
  }
}
