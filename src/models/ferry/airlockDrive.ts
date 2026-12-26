import { deck } from './layout'
import { Group, LatheGeometry, Vector2 } from 'three'
import { Parts } from '../parts'
import { doors, type DoorSide } from './doors'
import { paint as c } from './finish'

// Ship-local metres. The two outer plugs retract towards the centreline,
// then travel forward behind the skin. The inner pressure doors stay shut.
export const travel = { inward: 0.56, along: 2.01, z: deck.z }
export const pocket = {
  lining: 2.67, // end of the fixed vestibule side walls and handrails
  back: 2.71, // inside face of the pocket
  front: 3.1, // outside face, behind the fuselage skin
  soffit: 1.12,
}
const { z, along } = travel
const { back, front, soffit } = pocket

export function makeDrive() {
  const fixed = new Parts(),
    slider = new Parts(),
    pins = new Parts()
  const centre = z - along / 2
  // Closed box above the passage. There is no exterior guide or exposed rod.
  fixed.box(c.graphite, [2.359, 1.41, centre], [0.97, 0.09, 4.28])
  for (const x of [2.13, 2.59]) {
    fixed.box(c.steel, [x, 1.324, centre], [0.13, 0.086, 4.08])
    fixed.box(c.tile, [x, 1.274, centre], [0.074, 0.014, 4.03])
  }
  for (const end of [z + 1.02, z - along - 1.02])
    fixed.box(c.armor, [2.365, 1.201, end], [0.93, 0.35, 0.12])
  // A recessed partition separates the shuttling panel from the cabin.
  const pocketZ = z - 2.03
  fixed.box(c.graphite, [back - 0.032, -0.36, pocketZ], [0.064, 2.7, 2.39])
  fixed.box(
    c.graphite,
    [(front + back) / 2, -0.36, z - 3.19],
    [front - back, 2.7, 0.064],
  )
  fixed.box(
    c.tile,
    [(front + back) / 2, -1.7, pocketZ],
    [front - back - 0.008, 0.07, 2.38],
  )
  fixed.box(c.graphite, [2.28, 1.01, centre], [0.88, 0.06, 4.12])
  // A single carriage carries two transverse sleeves. Their hollow centres
  // accommodate the plungers without intersecting either end of the stroke.
  slider.box(c.armor, [2.358, 1.223, z], [0.687, 0.054, 1.42])
  for (const d of [-0.583, 0.583]) {
    const at = z + d
    const sleeve = [
      [0.032, 0],
      [0.058, 0],
      [0.058, 0.674],
      [0.032, 0.674],
      [0.032, 0],
    ]
    slider.add(
      new LatheGeometry(
        sleeve.map(([r, h]) => new Vector2(r, h)),
        16,
      ),
      c.titanium,
      [2.035, soffit, at],
      [0, 0, -Math.PI / 2],
    )
    slider.box(c.armor, [2.37, 1.183, at], [0.59, 0.038, 0.081])
    for (const x of [2.13, 2.59])
      slider.box(c.steel, [x, 1.256, at], [0.12, 0.019, 0.175])
    pins.strut(c.chrome, [2.636, soffit, at], [3.35, soffit, at], 0.024, 16)
    pins.box(
      c.titanium,
      [3.35, 0.915, at],
      [0.078, 0.496, 0.084],
      [0, 0, 0],
      0.012,
    )
    pins.box(c.armor, [3.404, 0.78, at], [0.147, 0.14, 0.136], [0, 0, 0], 0.009)
  }
  const hardware = slider.build('internal runners')
  const plug = pins.build('retraction pins')
  const housing = fixed.build('enclosed door pocket')
  return function installDrive(side: DoorSide, leaf: Group) {
    function mirror(part: Group) {
      const copy = part.clone()
      copy.scale.x = doors[side].sign
      return copy
    }
    const carriage = new Group()
    carriage.name = side + ' carriage'
    leaf.add(mirror(plug))
    carriage.add(mirror(hardware), leaf)
    const drive = new Group()
    drive.name = side + ' airlock'
    drive.add(mirror(housing), carriage)
    return drive
  }
}
