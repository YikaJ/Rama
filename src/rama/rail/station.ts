import * as T from 'three'
import { Batch, group, mesh } from '../kit'
import { softContacts } from '../landscape'
import { asset } from '../../scene/paths'
import {
  label,
  type,
  emblem,
  stripe,
  parts,
  paint,
  type Palette,
  ivory,
  pearl,
  steel,
  graphite,
  ink,
  gold,
  amber,
  white,
  charcoal,
  black,
} from './palette'
import { columns, deckHalf, edge, otherTrack, portals } from './service'
import { digits, interchange, directionOf, route, type Leg } from './network'

export async function floorTile() {
  const read = new T.TextureLoader()
  const load = (key: string) => read.loadAsync(asset('/rama/hall/floor_tiles_02-' + key + '.webp'))
  const herb = (file: string) => read.loadAsync(asset('/rama/park/fern_02-' + file + '.webp'))
  const [map, bump, arm, frond, mask] = await Promise.all([
    load('Diffuse'),
    load('nor_gl'),
    load('arm'),
    herb('Diffuse'),
    herb('Alpha'),
  ])
  map.colorSpace = T.SRGBColorSpace
  for (const t of [map, bump, arm]) {
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 8
    t.repeat.set(23, 2.25)
  }
  const mat = new T.MeshStandardMaterial({
    color: 0xb7c3c4,
    roughness: 0.64,
    metalness: 0.11,
    map,
    normalMap: bump,
    normalScale: new T.Vector2(0.21, 0.21),
    roughnessMap: arm,
    aoMap: arm,
    aoMapIntensity: 0.74,
    envMapIntensity: 0.77,
  })
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `
    vec3 tile=texture2D(map,vMapUv).rgb;
    // Filter grout by pixel footprint on the slab itself. No thin faces
    // crossing the lane, brass nosing or platform warning markings.
    vec2 grid=vMapUv*4.;
    vec2 dist=abs(fract(grid+.5)-.5);
    vec2 width=max(fwidth(grid),vec2(.0001));
    vec2 gap=clamp((.0035-dist)/width+.5,0.,1.)-clamp((-.0035-dist)/width+.5,0.,1.);
    diffuseColor.rgb*=(.49+.59*tile)*(.996-.32*max(gap.x,gap.y));
    `,
    )
  }
  frond.colorSpace = T.SRGBColorSpace
  return {
    floor: mat,
    fern: new T.MeshLambertMaterial({
      map: frond,
      alphaMap: mask,
      alphaTest: 0.37,
      side: T.DoubleSide,
      emissive: 0x162012,
    }),
  }
}
const both = [-1, 1]
export function terminal(
  parent: T.Group,
  m: Palette,
  tile: Awaited<ReturnType<typeof floorTile>>,
  plants: Record<string, T.BufferGeometry>,
  height: number,
  throughLift = false,
) {
  const root = group(parent),
    furnishings = group(root),
    b = parts(m),
    { shell, dark, metal, glass, round, rods, lit } = b
  root.name = 'Island platform and east concourse'
  const stone = new Batch(m.bar, m.stone)
  const shade = softContacts()
  const touch = new Batch(m.bar, m.rubber)
  const slat = new Batch(m.corner, paint(0.49, 0.14))
  const yellow = new Batch(m.bar, paint(0.57, 0.22))
  const ferns = [new Batch(plants.fern0, tile.fern), new Batch(plants.fern2, tile.fern)]
  const station = label(1400, 352, () => {}, 1.2),
    signs = both.map(() => label(1024, 192, () => {}, 1.43))
  const routeBand = label(1600, 160, () => {}, 1.12)
  const clock = label(1000, 416, () => {}, 1.4)
  const transfer = label(1024, 192, () => {}, 1.38)
  const gantry = both.map((sign, i) =>
    label(1680, 248, (c) => {
      stripe(c, 0, 0, 1680, 248, '#091b26')
      stripe(c, 20, 20, 177, 208, '#ffcf68')
      type(c, '' + (2 - i), 108, 126, 152, 750, '#131f2b', 'center')
      type(c, '观景车厢', 235, 100, 92, 650)
      type(c, 'PANORAMA', 239, 186, 39, 500, '#cae2e2')
      type(c, sign === 1 ? '←' : '→', 732, 119, 148, 550)
      stripe(c, 912, 48, 3, 152, '#567783')
      type(c, 'A', 997, 132, 128, 650, '#ffce69')
      type(c, '出站', 1122, 111, 88, 650, '#ffce69')
      type(c, 'EXIT', 1328, 125, 47, 550, '#ffce69')
      type(c, '↓', 1520, 112, 153, 650, '#ffce69')
    }),
  )
  const caution = label(1024, 90, (c) => {
    stripe(c, 0, 0, 1024, 90, '#ebb340')
    type(c, '请留意站台空隙     MIND THE GAP', 512, 45, 45, 700, '#392910', 'center')
  })
  const gateDigit = portals.map((_, i) =>
    label(256, 256, (c) => {
      stripe(c, 0, 0, 256, 256, '#07514f')
      type(c, digits(i + 1), 128, 99, 116, 680, '#f5f8ed', 'center')
      type(c, '候 车 区', 128, 203, 37, 600, '#d0eee3', 'center')
    }),
  )
  // The waiting area faces the rail edge. The other platform has its own
  // entrance and a separate lane, with daylight between the two roofs.
  for (const sign of both) {
    const gate = throughLift && sign > 0
    const side = (n: number) => (sign < 0 ? otherTrack : 0) + n * sign
    const mirror = sign === 1 ? Math.PI : 0
    const platform = mesh(
      root,
      new T.PlaneGeometry(92, 8.99).rotateX(-Math.PI / 2),
      tile.floor,
      0,
      0,
      side(6.21),
    )
    platform.receiveShadow = true
    stone.add(0, -0.58, side(6.203), 92, 1.142, 8.95, 0x8b9396)
    dark.add(0, -0.696, side(edge), 91.94, 0.64, 0.06, ink)
    shell.add(0, -0.17, side(edge), 92, 0.33, 0.093, ivory)
    yellow.add(0, -0.044, side(edge - 0.055), 92, 0.108, 0.039, amber)
    metal.add(0, 0.003, side(1.874), 92, 0.007, 0.29, steel)
    for (const z of [2.104, 2.671])
      yellow.add(0, 0.008, side(z), 91.93, 0.011, z < 2.5 ? 0.12 : 0.043, amber)
    for (let n = -45; n < 46; n++) {
      touch.add(n, 0.006, side(2.351), 0.987, 0.015, 0.308, 0xedb449)
      for (let k = 0; k < 4; k++)
        touch.add(n, 0.018, side(2.237 + k * 0.073), 0.943, 0.018, 0.028, 0xffcd66)
      if (n % 4 === 0) {
        lit.add(n, 0.018, side(2.801), 0.69, 0.009, 0.047, white)
        dark.add(n, -0.207, side(1.669), 2.55, 0.06, 0.03, black)
      }
    }
    // Weave a brushed metal channel and the thin aquamarine wayfinding
    // line into the terrazzo. Stand clear of the sliding door pockets.
    for (const z of [6.36, 6.86]) metal.add(0, 0.006, side(z), 91.96, 0.015, 0.026, 0xbeac80)
    dark.add(0, 0.004, side(6.61), 91.93, 0.008, 0.47, 0x536d72)
    for (let i = 0; i < portals.length; i++) {
      const x = portals[i]
      const signBoard = caution.install(furnishings, x, 0.03, side(2.329), 1.97, 0.174)
      signBoard.rotation.x = -Math.PI / 2
      if (sign < 0) signBoard.rotateZ(Math.PI)
      const number = gateDigit[i].install(furnishings, x, 0.012, side(3.88), 0.476, 0.476)
      number.rotation.x = -Math.PI / 2
      if (sign < 0) number.rotateZ(Math.PI)
      for (const dx of both) {
        metal.add(x + dx * 1.03, 0.011, side(3.491), 0.069, 0.019, 1.593, gold)
        for (const k of both)
          yellow.add(
            x + dx * 1.383 + 0.092 * k,
            0.012,
            side(3.194),
            0.048,
            0.019,
            0.321,
            amber,
            0.69 * k * sign,
          )
        lit.add(x + dx * 0.888, 0.023, side(2.074), 0.187, 0.012, 0.093, 0x91e8d3)
      }
    }

    for (const x of columns) {
      const z = side(8.28)
      if (!gate || x !== 0) {
        shade.add(x, 0.018, z, 2.14, 1, 2.14, 0xffffff)
        round.add(x, 0.209, z, 0.906, 0.421, 0.912, 0x43545a)
        metal.add(x, 0.428, z, 0.857, 0.073, 0.851, gold)
        round.add(x, 2.348, z, 0.543, 4.41, 0.603, ivory)
        metal.add(x, 1.23, z, 0.559, 0.208, 0.626, charcoal)
        metal.add(x, 1.373, z, 0.56, 0.031, 0.634, gold)
        lit.add(x, 1.226, z + sign * 0.309, 0.179, 0.042, 0.023, 0xa3eeea)
        // Branching supports and the underside of the light canopy.
        for (const s of both) {
          shell.add(x, 4.338, z + s * 1.04, 0.473, 3.18, 0.301, pearl, 0, 0, s * 0.841)
          metal.add(x, 4.293, z + s * 1.18, 0.325, 3.26, 0.101, 0x7e8077, 0, 0, s * 0.841)
          shell.add(x + 1.028 * s, 4.41, z, 0.315, 3.211, 0.418, ivory, 0, -s * 0.838)
        }
      }
      for (const s of both) {
        const u = x + s * 2.1
        const railX = gate && x === 0 ? s * 3.1 : u
        metal.add(railX, 0.488, side(10.37), 0.07, 0.98, 0.066, steel)
        glass.add(railX, 0.592, side(10.37), gate && x === 0 ? 2.14 : 4.14, 1.162, 1, 0xc8f3f4)
        shell.add(u, 5.232, side(7.38), 4.18, 0.196, 6.32, ivory)
        shell.add(u, 5.232, side(1.89), 4.18, 0.196, 2.62, pearl)
        // Rooflight between fixed opaque panel runs
        const skylight = mesh(root, new T.PlaneGeometry(4.168, 1.058), m.glass, u, 5.33, side(3.705))
        skylight.rotation.x = Math.PI / 2
      }
      shell.add(x, 5.043, side(5.58), 0.257, 0.228, 10.22, ivory)
      metal.add(x, 5.009, side(5.58), 0.132, 0.207, 10.22, 0xafbebc)
      for (const lane of [2.75, 4.83, 7.8, 9.77]) {
        dark.add(x, 5.079, side(lane), 8.303, 0.126, 0.217, 0x293d46)
        lit.add(x, 5.015, side(lane), 7.69, 0.042, 0.093, 0xffefc4)
      }
      if (Math.abs(x) === 42) continue
      const bench = x + 4.2
      shade.add(bench, 0.014, side(8.91), 4.5, 1, 1.52, 0xffffff)
      if (Math.abs(bench) > 6) {
        const bed = side(9.667)
        shell.add(bench, 0.49, bed, 6.87, 0.978, 0.746, 0xdcd8c9)
        dark.add(bench, 0.092, bed, 6.907, 0.177, 0.772, graphite)
        metal.add(bench, 0.912, bed, 6.923, 0.069, 0.796, gold)
        dark.add(bench, 0.995, bed, 6.74, 0.066, 0.666, 0x423a31)
        for (let i = 0; i < 14; i++) {
          const scale = 1.04 + 0.31 * Math.sin(x * 0.743 + i * 4.28)
          ferns[i % 2].add(
            bench - 3.14 + i * 0.483,
            1.01,
            bed + Math.sin(i) * 0.148,
            scale,
            scale * 1.2,
            scale,
            i % 3 ? 0x8ab376 : 0xb3c997,
            i * 2.94 + x * 0.5,
          )
        }
      }
      for (const s of both) metal.add(bench + s * 1.17, 0.218, side(8.846), 0.106, 0.452, 0.513, charcoal)
      for (let seat = -2; seat <= 2; seat++) {
        slat.add(bench + seat * 0.695, 0.454, side(8.732), 0.679, 0.118, 0.605, 0xc58d57)
        slat.add(
          bench + seat * 0.695,
          0.777,
          side(9.021),
          0.679,
          0.651,
          0.105,
          0x9d683e,
          0,
          0,
          sign * 0.153,
        )
        if (Math.abs(seat) !== 2)
          metal.add(bench + seat * 0.695, 0.586, side(8.743), 0.04, 0.17, 0.42, steel)
      }
    }
    for (const z of [1.112, 3.15, 4.265, 10.416]) {
      dark.add(0, 5.233, side(z), 92.52, 0.384, 0.152, 0x384952)
      metal.add(0, 5.071, side(z), 92.52, 0.033, 0.166, 0xb9945a)
    }
    // Linear baffles keep the roof away from a single flat white ceiling.
    for (let j = 0; j < 19; j++) metal.add(0, 5.097, side(5.4 + j * 0.099), 92.33, 0.124, 0.049, 0x988769)
    for (let k = 0; k < 8; k++) metal.add(0, 5.108, side(1.44 + k * 0.122), 92, 0.093, 0.036, 0xa1a9a7)
    // Stop all three rails at the stone returns on the through platform.
    // The opposite platform still needs continuous guarding.
    const reveal = 2.02
    for (const y of [0.057, 0.203, 1.213]) {
      const color = y > 1 ? gold : steel
      if (!gate) metal.add(0, y, side(10.37), 2 * deckHalf, 0.062, 0.102, color)
      else
        for (const s of both)
          metal.add((s * (deckHalf + reveal)) / 2, y, side(10.37), deckHalf - reveal, 0.062, 0.102, color)
    }
    for (const d of both) {
      metal.add(d * 45.92, 0.612, side(6.17), 0.083, 1.24, 8.45, steel)
      for (const y of [0.16, 1.173]) metal.add(d * 45.89, y, side(6.17), 0.09, 0.041, 8.48, amber)
      for (let j = 0; j < 26; j++)
        metal.add(d * 45.88, 0.607, side(2.16 + j * 0.32), 0.048, 1.17, 0.025, steel)
    }
    // Bilingual overhead wayfinding in both walking directions.
    for (const x of [-26.7, -4.2, 18.96, 38.6]) {
      const z = side(5.34)
      for (const r of both) {
        rods.add(x, 4.337, z + r * 1.638, 0.023, 1.71, 0.023, charcoal)
        gantry[sign > 0 ? 1 : 0].install(
          furnishings,
          x + r * 0.079,
          3.465,
          z,
          4.438,
          0.647,
          (r * Math.PI) / 2,
        )
      }
      dark.add(x, 3.465, z, 0.147, 0.693, 4.5, ink)
      metal.add(x, 3.084, z, 0.127, 0.047, 4.49, gold)
    }
    for (const x of [-29.4, -12.6, 12.6, 29.4]) {
      const z = side(8.27)
      const y = 2.372
      dark.add(x, y, z, 5.05, 1.333, 0.175, ink)
      metal.add(x, y + 0.683, z, 5.08, 0.052, 0.18, gold)
      for (const d of both) rods.add(x + d * 1.91, 3.986, z, 0.029, 2.34, 0.029, graphite)
      station.install(furnishings, x, y, z - sign * 0.094, 4.879, 1.221, mirror)
      station.install(furnishings, x, y, z + sign * 0.094, 4.879, 1.221, mirror + Math.PI)
      routeBand.install(furnishings, x, y + 0.998, z - sign * 0.104, 4.97, 0.469, mirror)
    }
    // Destination displays have a dark housing, back lighting, status and
    // transfer text. Content changes only when the train or stop changes.
    const z = side(9.074)
    if (gate) {
      for (const r of both) {
        stone.add(r * 2.73, 2.36, side(9.28), 1.42, 4.72, 2.58, ivory)
        metal.add(r * 2.08, 1.61, side(7.96), 0.145, 3.22, 0.23, gold)
        lit.add(r * 2.24, 1.84, side(7.96), 0.05, 2.51, 0.14, white)
      }
      dark.add(0, 4, side(9.3), 6.91, 1.55, 2.6, ink)
    } else {
      stone.add(0, 2.39, z, 6.876, 4.747, 1.89, 0xd7d8d1)
      dark.add(0, 1.616, side(8.075), 3.08, 3.249, 0.123, graphite)
      for (const r of both) {
        metal.add(r * 0.674, 1.55, side(7.991), 1.31, 3.109, 0.107, steel)
        dark.add(r * 0.655, 2.027, side(7.92), 1.067, 1.089, 0.052, ink)
        metal.add(r * 1.558, 1.758, side(7.947), 0.111, 3.547, 0.238, gold)
      }
    }
    lit.add(0, 3.174, side(7.921), 2.88, 0.065, 0.071, 0xa0fbe0)
    transfer.install(furnishings, 0, 3.781, side(gate ? 7.94 : 8.054), 5.244, 0.98, mirror)
    for (const r of both) {
      const x = 18.4 * r
      dark.add(x, 3.497, side(7.189), 3.19, 1.45, 0.19, ink)
      if (sign > 0) clock.install(furnishings, x, 3.497, side(7.082), 3.089, 1.363, mirror)
      else station.install(furnishings, x, 3.497, side(7.082), 3.089, 0.774, mirror)
      for (const q of both) rods.add(x + q * 1.171, 4.602, side(7.189), 0.022, 1.12, 0.022, charcoal)
    }
    for (const x of [-15.6, 8.4, 32.39]) {
      const next = signs[sign > 0 ? 1 : 0]
      dark.add(x, 3.25, side(2.086), 3.86, 0.831, 0.099, ink)
      next.install(furnishings, x, 3.25, side(2.15), 3.775, 0.697, mirror + Math.PI)
      next.install(furnishings, x, 3.25, side(2.023), 3.775, 0.697, mirror)
      for (const s of both) rods.add(x + s * 1.645, 4.239, side(2.086), 0.019, 1.556, 0.019, charcoal)
    }
  }
  for (const x of columns.filter((_, i) => i % 2 === 0)) {
    stone.add(x, -1.806, otherTrack * 0.5, 0.722, 1.374, 26.01, 0xe1ddd1)
    for (const side of both) {
      const h = height - 1.7
      const centerZ = otherTrack * 0.5 + side * 7.28
      rods.add(x, -2 - h * 0.5, centerZ, 0.842, h, 0.842, 0x9ca4a6)
      for (const arm of both) {
        shell.add(x + arm * 2.596, -4.426, centerZ, 0.766, 7.05, 1.37, ivory, 0, -arm * 0.886)
      }
      metal.add(x, -6.81, centerZ, 1.81, 0.398, 1.797, graphite)
      metal.add(x, -7.13, centerZ, 1.76, 0.13, 1.766, gold)
      stone.add(x, -height + 0.88, centerZ, 2.82, 1.77, 2.904, steel)
    }
  }
  // Terminate the lift core inside the bearing beam. Ending it at y=0
  // would place the caps of the shaft, ribs and strips on the floor tile.
  const beamY = -1.26
  const shaftHeight = height + beamY
  const shaftY = (beamY - height) * 0.5
  for (const side of both) {
    const z = otherTrack * 0.5 + side * 8.978
    dark.add(0, beamY, z, 91.97, 0.598, 8.55, 0x47575c)
    metal.add(0, -0.39, z + side * 4.371, 92.11, 0.19, 0.41, gold)
    for (const y of [-0.65, -0.81, -0.97]) metal.add(0, y, z + side * 4.446, 91.966, 0.056, 0.209, steel)
    for (const i of both) lit.add(i * 22.06, -0.134, z + side * 4.474, 38.94, 0.049, 0.166, 0xf6efca)
    // Lift shafts tie both waiting rooms to the street.
    if (throughLift && side > 0) continue
    dark.add(0, shaftY, z, 7.9, shaftHeight, 5.61, charcoal)
    for (const j of [-3.68, -1.1, 1.1, 3.68]) {
      stone.add(j, shaftY, z, 0.234, shaftHeight, 5.77, ivory)
      lit.add(j, shaftY, z + side * 2.893, 0.036, shaftHeight, 0.134, 0xa6dfe9)
    }
  }
  for (const fern of ferns) fern.build(furnishings)
  stone.build(root, true)
  touch.build(furnishings)
  yellow.build(furnishings)
  slat.build(furnishings, true)
  shade.build(furnishings)
  b.build(root)

  let prev = '',
    clockText = ''
  const info = (leg: Leg, status: string, eta: string) => {
    const key = leg.line.id + leg.start.id + leg.dir + leg.end.id + directionOf(leg)
    if (prev !== key) {
      prev = key
      const { line, start } = leg,
        tint = line.tint
      const outbound = interchange(line, start)
      station.refresh((c) => {
        stripe(c, 0, 0, 1400, 352, '#0c2330')
        stripe(c, 0, 0, 306, 352, tint)
        type(c, line.id, 153, 128, 126, 750, '#06222c', 'center')
        type(c, line.ring ? '环 线' : '纵 线', 153, 252, 58, 600, '#06222c', 'center')
        type(c, start.name, 368, 139, 152, 630, '#f6f6e8', 'left', 815)
        type(c, start.en.toUpperCase(), 371, 272, 54, 570, '#bcdbd9', 'left', 821)
        emblem(c, 1275, 175, 161, tint)
      })
      transfer.refresh((c) => {
        stripe(c, 0, 0, 1024, 192, '#102736')
        type(c, throughLift ? 'A    出站' : 'A    出口', 41, 103, 81, 690, tint)
        type(
          c,
          outbound ? '换乘   ' + outbound.id : throughLift ? '前往' + start.name : '暂未开放',
          963,
          101,
          60,
          550,
          '#eefffa',
          'right',
          578,
        )
      })
      signs.forEach((sign, i) =>
        sign.refresh((c) => {
          const boarding = i === 1 || leg.path ? leg : route(line, start, leg.dir === 1 ? -1 : 1)
          stripe(c, 0, 0, 1024, 192, '#0a222d')
          type(c, '下站', 44, 74, 61, 630, '#eafffb')
          type(c, 'NEXT', 44, 143, 36, 550, tint)
          type(c, boarding.end.name, 230, 99, 81, 600, tint, 'left', 563)
          type(c, directionOf(boarding), 975, 102, 44, 610, '#d1eee7', 'right')
        }),
      )
      routeBand.refresh((c) => {
        stripe(c, 0, 0, 1600, 160, '#132d35')
        stripe(c, 75, 107, 1448, 10, tint)
        const stops = leg.path ? [start, leg.end] : line.stops
        for (const [i, k] of stops.entries()) {
          const x = 75 + (1448 * i) / (stops.length - 1)
          c.fillStyle = k === start ? tint : '#e8f0ed'
          c.beginPath()
          c.arc(x, 112, k === start ? 23 : 14, 0, 2 * Math.PI)
          c.fill()
          type(c, k.name, x, 51, 32, 580, k === start ? tint : '#f5f5ef', 'center', 128)
        }
      })
      clockText = ''
    }
    if (clockText === status + eta) return
    clockText = status + eta
    clock.refresh((c) => {
      stripe(c, 0, 0, 1000, 416, '#071f2b')
      type(c, leg.line.id + '  ' + directionOf(leg), 40, 68, 56, 710, leg.line.tint)
      type(c, '发车信息     SERVICE', 954, 71, 36, 500, '#bcdedd', 'right')
      stripe(c, 42, 125, 911, 3, '#719495')
      type(c, leg.end.name, 46, 221, 85, 600, '#fcffe8', 'left', 571)
      type(c, eta, 954, 223, 84, 680, leg.line.tint, 'right', 297)
      type(c, status, 47, 345, 50, 610, '#a2f1d7')
      type(c, '4 节编组', 957, 350, 45, 600, '#a2bfbe', 'right')
    })
  }
  return { root, info, furnishings }
}
