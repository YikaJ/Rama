import * as T from 'three'
import { Parts } from '../parts'
import { paint as c, stencil } from './finish'
import { doors, doorSides } from './doors'
import { pocket, travel } from './airlockDrive'
import { deck } from './layout'

export function vestibule(p: Parts, g: T.Group) {
  const { z } = travel
  const half = pocket.lining
  // Only a pressurised boarding berth releases the split inner shutter.
  // In the inspector the two independent plug doors still face a closed seal.
  for (const j of [-1, 1]) {
    const leaf = new Parts(),
      group = new T.Group()
    group.name = j === 1 ? 'transfer upper' : 'transfer lower'
    const y = -0.33 + j * 0.645
    leaf.box(
      c.graphite,
      [0, y - (j < 0 ? 0.012 : 0), z],
      [0.35, j < 0 ? 1.266 : 1.29, 1.74],
    )
    // Short returns travel with the split shutter and close the two branch
    // openings in a sealed airlock. There is no line of sight through the hull.
    for (const side of [-1, 1]) {
      leaf.box(c.graphite, [0, y, z + side * 0.932], [2.134, 1.255, 0.118])
      leaf.box(c.cream, [0, y, z + side * 0.858], [2.121, 1.195, 0.045])
    }
    // The structural cap on the lower half becomes the centre of the floor.
    if (j < 0) leaf.box(c.titanium, [0, -0.342, z], [0.52, 0.024, 1.74])
    for (const side of doorSides) {
      const { sign: s, code } = doors[side]
      for (const k of [-1, 1]) {
        leaf.box(c.door, [s * 0.19, y, z + k * 0.359], [0.076, 1.221, 0.694])
        if (j > 0)
          leaf.box(c.glass, [s * 0.237, 0.11, z + k * 0.36], [0.02, 0.53, 0.41])
        else
          leaf.box(c.red, [s * 0.234, -1.21, z + k * 0.36], [0.02, 0.11, 0.681])
      }
      if (j < 0)
        stencil(
          group,
          code,
          0.54,
          0.32,
          [s * 0.246, -0.611, z + s * 0.346],
          [0, (s * Math.PI) / 2, 0],
        )
      else leaf.box(c.warm, [s * 0.23, 0.72, z], [0.043, 0.06, 1.25])
    }
    group.add(leaf.build('transfer shutter'))
    g.add(group)
  }
  for (const s of [-1, 1]) {
    p.box(c.graphite, [s * 1.957, -1.748, z], [3.366, 0.17, 1.93])
    p.box(
      c.armor,
      [(s * (half + 0.27)) / 2, 0.957, z],
      [half - 0.27, 0.085, 2.16],
    )
    for (const j of [-1, 1]) {
      const edge = deck.portal + 0.025
      const x = (s * (edge + half)) / 2
      p.box(
        c.graphite,
        [x, -0.354, z + j * 1.017],
        [half - edge - 0.008, 2.66, 0.227],
      )
      p.box(c.white, [s * 1.47, 0.885, z + j * 0.64], [2.34, 0.048, 0.071])
      p.strut(
        c.copper,
        [s * half, -0.62, z + j * 0.789],
        [s * 1.125, -0.62, z + j * 0.789],
        0.032,
      )
      for (const u of [1.13, 2.56])
        p.strut(
          c.copper,
          [s * u, -0.62, z + j * 0.789],
          [s * u, -0.62, z + j * 0.92],
          0.028,
        )
      for (let i = 0; i < 3; i++) {
        const u = s * (1.329 + i * 0.52)
        p.box(c.cream, [u, -0.31, z + j * 0.896], [0.489, 2.43, 0.055])
        p.box(c.armor, [u, -1.126, z + j * 0.845], [0.487, 0.76, 0.079])
        p.box(c.phosphor, [u, -1.61, z + j * 0.753], [0.35, 0.018, 0.027])
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = s * (0.515 + i * 0.477)
      p.box(c.titanium, [x, -1.635, z], [0.471, 0.04, 1.53])
      for (let k = 0; k < 6; k++)
        p.box(c.tile, [x - 0.202 + k * 0.08, -1.61, z], [0.017, 0.018, 1.42])
    }
  }
  const light = new T.PointLight(0xffdeb3, 4.6, 4.2)
  light.position.set(0, 0.69, z)
  g.add(light)
}
