import * as T from 'three'
import { m, Parts, tau } from './parts'
import { plumeGeometry, plumeMaterial } from './plasma'
import { skins } from './structure'

// The load ring sits below the solar spars. The outlet stays at the original
// lowest survey point, so height adjustments move the throat and plume as one.
export const outlet = -4187.5
const arc = new T.MeshBasicMaterial({ color: new T.Color(0.15, 1.45, 4.8) })
const emitter = new T.MeshBasicMaterial({ color: new T.Color(3.4, 5.9, 9.2) })
skins.add(arc)
skins.add(emitter)

export function cityDrive() {
  const p = new Parts()
  p.drum(m.dark, -2780, 326, 680, 360, 80)
  p.drum(m.alloy, -3135, 362, 180, 333, 80)
  p.drum(m.dark, -3375, 307, 400, 227, 80)
  for (const [y, r, d] of [
    [-2520, 389, 34],
    [-2670, 354, 48],
    [-2860, 373, 30],
    [-3080, 425, 86],
    [-3160, 395, 36],
    [-3260, 354, 25],
    [-3370, 313, 32],
    [-3500, 317, 36],
  ]) {
    p.drum(m.alloy, y, r, d, r, 96)
    p.torus(m.black, y + 0.29 * d, r, 6, 96)
    p.torus(y === -3370 ? arc : m.grey, y - 0.33 * d, r, 5, 96)
  }
  // Open, double-walled nozzle. There is no cylinder end cap across the exit.
  const shell = (mat: T.Material, profile: number[][]) =>
    p.add(
      new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        128,
      ),
      mat,
      [0, 0, 0],
    )
  shell(m.dark, [
    [564, outlet],
    [559, -4084],
    [492, -3970],
    [367, -3760],
    [302, -3570],
    [281, -3480],
  ])
  shell(m.alloy, [
    [564, outlet],
    [554, -4138],
    [534, -4080],
    [487, -3977],
    [469, -3957],
  ])
  shell(m.black, [
    [285, -3490],
    [238, -3527],
    [262, -3620],
    [359, -3850],
    [446, -4020],
    [517, outlet],
    [564, outlet],
  ])
  p.drum(emitter, -3550, 247, 26, 247, 96)
  for (const [y, r] of [
    [-3630, 261],
    [-3740, 307],
    [-3860, 355],
    [-4020, 437],
    [-4135, 485],
  ])
    p.torus(arc, y, r, 6, 112)
  for (const [y, r] of [
    [-3600, 315],
    [-3790, 395],
    [-3970, 499],
    [-4100, 558],
    [-4162, 565],
  ]) {
    p.torus(m.alloy, y, r, 12, 112)
    p.torus(m.black, y + 15, r, 6, 112)
  }
  for (let i = 0; i < 36; i++)
    p.frame((i * tau) / 36, () => {
      const rib = i % 3 === 0
      p.strut(
        rib ? m.ivory : m.grey,
        [0, -2450, 383],
        [0, -3039, 401],
        rib ? 22 : 10,
        6,
      )
      p.strut(m.copper, [22, -2536, 346], [22, -3084, 375], 9, 6)
      p.box(rib ? m.orange : m.grey, [0, -3038, 400], [56, 138, 67])
      p.box(m.dark, [0, -3025, 434], [42, 90, 8])
      for (let j = 0; j < 4; j++)
        p.box(m.alloy, [0, -2999 - j * 18, 439], [44, 8, 9])
      p.box(i % 4 === 0 ? m.warm : m.ice, [0, -3105, 436], [26, 5, 4])
      p.strut(m.grey, [0, -3146, 379], [0, -3560, 313], 18, 6)
      p.strut(m.copper, [15, -3241, 333], [15, -3580, 310], 7, 6)
      p.strut(m.alloy, [0, -3560, 313], [0, -3775, 392], 13, 6)
      p.strut(rib ? m.white : m.grey, [0, -3775, 392], [0, -4092, 557], 16, 6)
      p.box(m.dark, [0, -4120, 560], [67, 77, 21], [-0.18, 0, 0])
      p.box(rib ? m.ivory : m.alloy, [0, -4149, 571], [61, 29, 15])
      p.box(arc, [0, -4174, 561], [52, 7, 16])
      if (!rib) return
      p.strut(m.white, [0, -3020, 423], [0, -3330, 426], 21, 6)
      p.strut(m.alloy, [0, -3330, 426], [0, -3870, 458], 14, 6)
      p.strut(m.grey, [0, -3341, 425], [0, -3477, 310], 13, 6)
      for (let j = 0; j < 8; j++)
        p.box(m.grey, [0, -3128 - j * 23, 444], [60, 10, 35])
      p.box(m.red, [0, -3345, 442], [9, 9, 9])
    })
  return p.build('axial drive')
}

export function driveExhaust(height: number) {
  const group = new T.Group()
  group.name = 'axial exhaust'
  group.position.y = outlet * height
  group.rotation.x = Math.PI / 2
  const geo = plumeGeometry(96, 64)
  const material = plumeMaterial(true)
  const skirt = new T.Mesh(geo, material)
  const core = new T.Mesh(geo, material)
  core.position.z = -350 * height
  skirt.position.z = -55 * height
  group.add(skirt, core)
  function update(now: number) {
    const pulse = 1 + 0.018 * Math.sin(now * 2.9) + 0.011 * Math.sin(now * 7.13)
    material.uniforms.time.value = now
    skirt.scale.set(485, 485, 3260 * pulse)
    core.scale.set(294, 294, 2140 * pulse)
  }
  update(0)
  return {
    group,
    update,
    dispose() {
      group.removeFromParent()
      material.dispose()
      geo.dispose()
    },
  }
}
