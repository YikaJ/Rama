import * as T from 'three'
import { Batch, group, mesh, flat } from './kit'
import { Skin } from './facade'
import { random, tau } from './plan'
import { grainMap } from '../rendering/grain'

const radius = (y: number) => 23.7 - 9.42 * Math.pow(Math.max(0, y) / 150, 1.42)
const deckColor = 0xdcdbcf,
  lintel = 0x314449,
  accent = 0xdbac68
const { smoothstep } = T.MathUtils

export function ceramic() {
  const mat = new T.MeshStandardMaterial({ roughness: 0.46, metalness: 0.24, side: T.DoubleSide })
  mat.onBeforeCompile = (s) => {
    s.uniforms.patina = { value: grainMap() }
    s.vertexShader =
      'varying vec2 leafPanel;\n' +
      s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nleafPanel=uv;')
    s.fragmentShader =
      'varying vec2 leafPanel;uniform sampler2D patina;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 q=leafPanel;
      q.y+=.14*floor(q.x);
      vec2 tile=fract(q);
      vec2 pixel=max(vec2(.001),fwidth(leafPanel));
      vec2 cell=(floor(q)+.5)/512.;
      vec3 seed=texture2D(patina,cell).rgb;
      vec2 seam=1.-smoothstep(vec2(.002),.64*pixel+.007,min(tile,1.-tile));
      float fastener=length(min(tile,1.-tile)-vec2(.071,.043));
      float bolt=(1.-smoothstep(.008,.018+pixel.x*.29,fastener))*(1.-smoothstep(.018,.151,pixel.x));
      float detail=texture2D(patina,leafPanel*.087).r;
      float runoff=texture2D(patina,leafPanel*vec2(.25,.0026)).g*smoothstep(.14,.99,tile.y);
      diffuseColor.rgb*=vec3(.94,.914,.836)*(.85+seed.r*.16+.076*detail-.118*runoff);
      diffuseColor.rgb*=1.-.35*max(seam.x,seam.y)-.46*bolt;
    `,
      )
  }
  return mat
}

// Profile of the paired structural leaves. The two sides stop at different
// heights. Cladding, the recessed spine, reveals and copper edges all sample
// this same curve, even through the flare where the leaves meet the podium.
function leaf(at: number, side: number, a: number, extra: number) {
  const high = side < 0 ? 165 : 156
  const t = at / high,
    foot = (1 - t) ** 7,
    tip = 1 - 0.996 * t ** 9
  const edge = 4.1 + foot * 6.9 + 1.02 * Math.sin(3 * t)
  const width = (edge + extra) * tip
  const x = side * (radius(at) + edge * 0.59 + foot * 16.6 - 1.67 * t + width * Math.cos(a))
  const z = (14.7 + foot * 3.3 + extra) * Math.sin(a) * tip - 7.7 * foot + 1.13 + 5 * t * t
  return [x, at, z]
}

function buttresses(tower: T.Group, metal: T.Material, glow: T.Material, plate: T.Material) {
  const tiles = new Skin(),
    rails = new Skin(),
    strips = new Skin(),
    core = new Skin()
  for (const side of [-1, 1]) {
    const top = side < 0 ? 165 : 156
    // Large gaps are three-dimensional shadow reveals. Finer shiplap
    // joints and fasteners are sampled in the ceramic finish.
    function ribbon(g: Skin, a: number, b: number, offset: number, steps = 1) {
      for (let j = 0; j < steps; j++) {
        g.strip(66, (t, k) => {
          const angle = a + ((b - a) * (j + k)) / steps
          return [...leaf(t * top, side, angle, offset), angle * 3.41, (t * top) / 3.65]
        })
      }
    }
    ribbon(core, 0, tau, -0.31, 36)
    for (const [a, b] of [
      [-0.6, 0.734],
      [0.813, 1.089],
      [1.146, 1.391],
      [1.754, 2.27],
      [2.343, 2.76],
      [2.84, 3.83],
      [3.91, 4.82],
      [4.901, 5.612],
    ]) {
      ribbon(tiles, a, b, 0, Math.max(3, Math.ceil((b - a) * 7)))
      ribbon(rails, a - 0.033, a, 0.136)
      for (const end of [a, b]) {
        tiles.strip(66, (t, k) => [...leaf(t * top, side, end, -0.39 * k), end * 3.41, (t * top) / 3.65])
      }
    }
    for (const a of [1.398, 1.69, 2.291, 3.846, 4.86]) ribbon(rails, a, a + 0.044, 0.177)
    for (const a of [1.473, 1.552, 1.631]) ribbon(rails, a, a + 0.022, -0.18)
    ribbon(strips, 1.437, 1.464, -0.125)
    ribbon(strips, 2.322, 2.334, -0.141)
    for (let j = 0; j < 42; j++) {
      const y = 3.84 * j + 1.54
      if (y > top - 1.5) continue
      rails.strip(6, (t, k) => [...leaf(y + k * 0.14, side, 1.39 + t * 0.36, 0.093), t, k])
    }
    // Ties to the inner load-bearing columns at the sky foyers.
    for (const y of [19.9, 52.7, 94.2, 130.49, 139.35]) {
      for (const dy of [0, 0.36])
        rails.strip(26, (t, k) => [...leaf(y + dy + k * 0.19, side, -0.27 + t * 3.6, 0.18), t, k])
    }
  }
  mesh(
    tower,
    core.geometry(),
    new T.MeshStandardMaterial({ color: 0x30474b, roughness: 0.48, metalness: 0.38, side: T.DoubleSide }),
  )
  mesh(tower, tiles.geometry(), plate)
  mesh(tower, rails.geometry(), metal)
  mesh(tower, strips.geometry(), glow)
}

// A ledge is a short swept cross-section, not an opaque cylinder across
// a window. Undersides, seals, infinity rails and planters are real returns.
function course(batch: Skin, y: number, points: number[][], modulate = 0) {
  const segments = 84
  for (let i = 1; i < points.length; i++) {
    batch.strip(segments, (t, k) => {
      const [dr, dy] = points[i - 1 + k]
      const a = t * tau,
        r = radius(y) + dr + modulate * Math.sin(a * 2 + y * 0.048)
      return [r * Math.sin(a), y + dy, r * 1.09 * Math.cos(a), t * 42, (y + dy) / 4.1]
    })
  }
}

function part(
  a: Batch,
  x: number,
  y: number,
  z: number,
  X: number,
  Y: number,
  Z: number,
  size: number,
  tint: number,
) {
  const dx = X - x,
    dy = Y - y,
    dz = Z - z
  a.add(
    0.5 * (x + X),
    0.5 * (y + Y),
    0.5 * (z + Z),
    size,
    Math.hypot(dx, dy, dz),
    size,
    tint,
    0,
    -Math.atan2(dx, dy),
    Math.atan2(dz, Math.hypot(dx, dy)),
  )
}

function stack(
  tower: T.Group,
  glass: T.Material,
  metal: T.Material,
  glow: T.Material,
  side: number,
  foliage: T.Material,
) {
  const ribbon = new Skin(),
    inside = new Skin(),
    lips = new Skin(),
    rings = new Skin(),
    lanterns = new Skin()
  const ivory = new T.MeshStandardMaterial({
    color: deckColor,
    roughness: 0.52,
    metalness: 0.18,
    side: T.DoubleSide,
  })
  const graphite = new T.MeshStandardMaterial({
    color: 0x34505b,
    roughness: 0.52,
    metalness: 0.48,
    side: T.DoubleSide,
  })
  const columns = new Batch(new T.CylinderGeometry(0.91, 1, 1, 8))
  const hardware = new Batch()
  const rail = new Batch(undefined, flat(0xffdd96))
  const spring = random(side === 1 ? 892 : 520)
  let level = 0
  const floor = (at: number, h: number, offset: number, panes: number) => {
    ribbon.strip(2 * panes, (t, k) => {
      const angle = t * tau,
        y = at + k * h
      const r = radius(y) + offset
      return [Math.sin(angle) * r, y, Math.cos(angle) * r * 1.09, t * panes, level + k]
    })
    level++
  }
  // Split the enclosure at two double-height winter gardens. Recessing
  // the inner wall leaves space for a passage, trees and an open truss.
  const bays = 40
  for (const [low, storeys] of [
    [18.4, 8],
    [60, 8],
    [101.6, 7],
  ]) {
    for (let j = 0; j < storeys; j++) {
      const y = low + j * 4.16
      floor(y, 4.16, 0, bays)
      const depth = j % 4 === 0 ? 0.94 : 0.45
      course(inside, y, [
        [0.1, -0.48],
        [0.144, -0.36],
        [depth + 0.065, -0.16],
        [depth + 0.065, 0.149],
        [0.09, 0.149],
      ])
      course(lips, y, [
        [depth + 0.092, -0.104],
        [depth + 0.15, 0.067],
        [depth + 0.11, 0.187],
        [0.05, 0.26],
      ])
      if (j % 4 === 0)
        course(rings, y, [
          [depth + 0.04, -0.323],
          [depth + 0.055, -0.23],
        ])
    }
    // Tall vertical solar blades protect the outer work bays, interrupted
    // only at the double-height terraces. They splay toward the open ends.
    for (let i = 0; i < 2 * bays; i++) {
      const a = (i * tau) / (2 * bays)
      const top = low + storeys * 4.16
      const start = radius(low) + 0.296,
        end = radius(top) + 0.296
      const depth = (i % 4 === 0 ? 0.72 : 0.286) + 0.51 * Math.pow(Math.abs(Math.sin(a)), 3)
      part(
        columns,
        start * Math.sin(a),
        low,
        start * 1.09 * Math.cos(a),
        end * Math.sin(a),
        top,
        end * 1.09 * Math.cos(a),
        i % 4 === 0 ? 0.131 : 0.056,
        i % 4 === 0 ? 0xe2cb9f : 0x9baba9,
      )
      if (Math.abs(Math.sin(a)) > 0.29 || i % 4 === 0) {
        const r = 0.5 * (start + end) + depth * 0.36
        const inclination = Math.atan2(start - end, top - low)
        hardware.add(
          r * Math.sin(a),
          (low + top) / 2,
          r * 1.09 * Math.cos(a),
          i % 4 === 0 ? 0.213 : 0.117,
          top - low,
          depth,
          i % 4 === 0 ? 0xb19976 : 0x71878a,
          a,
          0,
          -inclination,
        )
      }
    }
  }
  const gardens = new Batch(new T.PlaneGeometry(), foliage)
  for (const [y, height] of [
    [51.68, 8.32],
    [93.28, 8.32],
    [130.72, 9.68],
  ]) {
    floor(y, height, -4.08, 28)
    course(inside, y, [
      [2.31, -1.21],
      [2.56, -0.95],
      [2.56, -0.13],
      [2.32, 0.14],
      [-4.41, 0.21],
    ])
    course(lips, y, [
      [-0.41, -1.41],
      [2.23, -1.19],
      [2.56, -0.83],
      [2.61, -0.46],
      [2.6, -0.28],
      [2.13, 0.018],
      [-4.76, 0.19],
    ])
    course(rings, y, [
      [2.62, -0.52],
      [2.64, -0.37],
    ])
    course(lanterns, y, [
      [2.57, -0.97],
      [2.59, -0.89],
    ])
    course(lips, y + height, [
      [-4.61, -0.45],
      [0.42, -0.45],
      [1.63, -0.23],
      [1.86, 0.13],
      [1.45, 0.424],
      [-2.3, 0.396],
    ])
    course(lanterns, y + height, [
      [-2.75, -0.515],
      [-2.33, -0.515],
    ])
    course(inside, y + height, [
      [-4.08, -0.69],
      [-2.83, -0.56],
    ])
    course(lips, y, [
      [1.73, 0.18],
      [1.76, 0.542],
      [0.43, 0.592],
    ])
    course(rings, y, [
      [1.79, 0.43],
      [1.76, 0.51],
    ])
    for (let i = 0; i < 24; i++) {
      const a = (tau * (i + 0.5)) / 24,
        rr = radius(y)
      hardware.add(
        Math.sin(a) * (rr - 4.03),
        y + height * 0.5,
        Math.cos(a) * (rr - 4.03) * 1.09,
        0.28,
        height,
        0.54,
        0x584d43,
        a,
      )
      rail.add(
        Math.sin(a) * (rr - 2.95),
        y + height - 0.575,
        Math.cos(a) * (rr - 2.95) * 1.09,
        0.316,
        0.081,
        1.91,
        0xffcb70,
        a,
      )
    }
    course(rings, y, [
      [2.23, 1.14],
      [2.23, 1.242],
    ])
    course(inside, y, [
      [2.15, 0.524],
      [2.15, 0.581],
    ])
    for (let j = 0; j < 32; j++) {
      const a = (j * tau) / 32
      const rr = radius(y)
      const post = (ang: number, dist: number, h: number, r: number, tint: number) => {
        columns.add(Math.sin(ang) * dist, y + h * 0.5, Math.cos(ang) * dist * 1.09, r, h, r, tint)
      }
      post(a, rr - 0.96, height - 0.34, 0.206, deckColor)
      post(a, rr + 2.21, 1.17, 0.046, lintel)
      if (j % 4 === 0) {
        for (const sign of [-1, 1]) {
          const u = a + sign * 0.224,
            lo = rr + 1.69,
            hi = radius(y + height) + 0.26
          part(
            columns,
            Math.sin(a) * lo,
            y,
            Math.cos(a) * lo * 1.09,
            Math.sin(u) * hi,
            y + height,
            Math.cos(u) * hi * 1.09,
            0.216,
            0xf2e4c6,
          )
        }
      }
      if (Math.cos(a) > 0.37 && Math.abs(Math.sin(a)) < 0.21) continue
      const size = 0.63 + spring() * 1.97
      post(a + 0.06, rr + 0.38, size, 0.091, 0x47382f)
      for (let k = 0; k < 21; k++) {
        const t = a + 0.105 * spring(),
          d = rr + 0.36 + spring() * 0.78
        const b = k < 9 ? 0.78 : spring() * 0.78 + size
        gardens.add(
          Math.sin(t) * d,
          y + b,
          Math.cos(t) * d * 1.09,
          1.61 + 1.19 * spring(),
          1.42 + spring() * 0.97,
          1,
          [0x5a8f46, 0x97ab62, 0x649452, 0xadc368][k % 4],
          t + k * 2.4,
          0.46 * (spring() - 0.5),
          spring() - 0.5,
        )
      }
    }
  }
  // Observatory and service crown. Repeated brise-soleil fins screen the
  // plant room and break up the edges where the silhouette meets the lamp.
  floor(140.4, 4.23, -0.87, 36)
  floor(144.63, 2.69, -3.6, 31)
  course(lips, 144.63, [
    [-0.78, -0.65],
    [0.87, -0.1],
    [1, 0.32],
    [0.89, 0.6],
    [-3.93, 0.77],
  ])
  course(rings, 144.63, [
    [1.08, 0.085],
    [1.07, 0.259],
  ])
  course(inside, 147.32, [
    [-3.57, -0.51],
    [-2.66, -0.35],
    [-2.77, 0.22],
    [-13.65, 0.22],
  ])
  course(lanterns, 147.32, [
    [-2.61, -0.127],
    [-2.61, 0.0],
  ])
  const top = radius(146)
  for (let i = 0; i < 94; i++) {
    const a = (i * tau) / 94,
      rr = top - 2.87
    hardware.add(Math.sin(a) * rr, 146.11, Math.cos(a) * rr * 1.09, 0.12, 1.81, 0.41, 0xc3b599, a)
  }
  // Paired service tracks run vertically within the sky-garden line,
  // flanked by two continuous bronze fins and a recessed glazed slot.
  const stop = new T.Group()
  const hoistFrame = new Batch(),
    hoistGlass = new Batch(undefined, new T.MeshStandardMaterial({ metalness: 0.56, roughness: 0.22 }))
  for (const sign of [-1, 1]) {
    hoistFrame.add(sign * 1.54, 0, 0, 0.22, 5.2, 2.34, deckColor)
    hoistFrame.add(0, sign * 2.47, 0, 3.21, 0.36, 2.33, deckColor)
    hoistFrame.add(0, sign * 2.08, 1.13, 3.04, 0.14, 0.14, accent)
    hoistFrame.add(0.71 * sign, 0, 1.12, 0.096, 4.42, 0.1, 0x86755c)
    hoistFrame.add(0, sign * 2.211, 1.14, 3.08, 0.1, 0.13, 0xffdc87)
    hoistFrame.add(sign * 1.7, 0, -0.08, 0.29, 4.6, 1.62, 0x4c6066)
    for (let i = 0; i < 6; i++)
      hoistFrame.add(sign * 1.743, -1.71 + i * 0.693, 0.08, 0.31, 0.16, 1.47, accent)
  }
  hoistGlass.add(0, 0, 0.06, 3.02, 4.83, 1.97, 0x396976)
  hoistFrame.build(stop)
  hoistGlass.build(stop)
  const angle = -0.556 * side
  stop.rotation.y = angle
  tower.add(stop)
  for (let j = 0; j < 30; j++) {
    const y = 17.5 + j * 4.1,
      dist = radius(y) + 4.23
    const next = radius(y + 4.1) + 4.23
    for (const s of [-1, 1]) {
      const k = s * 1.83
      part(
        columns,
        dist * Math.sin(angle) + k * Math.cos(angle),
        y,
        dist * 1.09 * Math.cos(angle) - k * Math.sin(angle),
        next * Math.sin(angle) + k * Math.cos(angle),
        y + 4.1,
        next * 1.09 * Math.cos(angle) - k * Math.sin(angle),
        0.143,
        accent,
      )
      const radius0 = dist - 2.36
      hardware.add(
        Math.sin(angle) * radius0 + k * Math.cos(angle),
        y,
        Math.cos(angle) * radius0 * 1.09 - k * Math.sin(angle),
        0.184,
        0.26,
        4.78,
        0x71644f,
        angle,
      )
      if (j % 3 === 1)
        rail.add(
          dist * Math.sin(angle) + k * Math.cos(angle),
          y + 0.13,
          dist * 1.09 * Math.cos(angle) - k * Math.sin(angle),
          0.34,
          0.19,
          0.34,
          0xffd393,
        )
    }
  }
  // Enclose the base of the chamber inside the raised public concourse.
  floor(0.12, 8.3, -0.572, 38)
  floor(8.42, 9.98, -0.572, 38)
  course(lips, 18.4, [
    [0.1, -1.85],
    [1.42, -1.38],
    [1.73, -0.28],
    [0.12, 0.096],
  ])
  // Shaded crown with ribbed central skylight above the debating floor.
  const lens = mesh(
    tower,
    new T.SphereGeometry(10, 54, 16, 0, tau, 0, Math.PI / 2),
    new T.MeshStandardMaterial({ color: 0x4e7b7b, metalness: 0.72, roughness: 0.214 }),
    0,
    147.38,
    0,
  )
  lens.scale.y = 0.41
  for (let i = 0; i < 22; i++) {
    const a = (tau * i) / 22
    for (let j = 0; j < 9; j++) {
      const f = (j * Math.PI) / 18,
        g = f + Math.PI / 18
      const r = 10.14 * Math.cos(f),
        R = 10.14 * Math.cos(g)
      part(
        columns,
        r * Math.cos(a),
        147.41 + 4.21 * Math.sin(f),
        r * Math.sin(a),
        R * Math.cos(a),
        147.41 + 4.21 * Math.sin(g),
        R * Math.sin(a),
        0.104,
        accent,
      )
    }
  }
  mesh(tower, ribbon.geometry(), glass)
  mesh(tower, inside.geometry(), graphite)
  mesh(tower, lips.geometry(), ivory)
  mesh(tower, rings.geometry(), metal)
  mesh(tower, lanterns.geometry(), glow)
  columns.build(tower)
  hardware.build(tower)
  rail.build(tower)
  gardens.build(tower)
  return (time: number) => {
    const u = (time + side * 24 + 112) % 112
    const level = u < 56 ? smoothstep(u, 4, 51) : 1 - smoothstep(u, 60, 107)
    const y = 22.26 + level * 104
    const d = radius(y) + 4.26
    stop.position.set(d * Math.sin(angle), y, d * 1.09 * Math.cos(angle))
  }
}

export function council(root: T.Group, wall: T.ShaderMaterial, foliage: T.Material) {
  const metal = new T.MeshStandardMaterial({
    color: 0xecbb71,
    roughness: 0.32,
    metalness: 0.69,
    side: T.DoubleSide,
  })
  const light = flat(0xffecc2)
  light.side = T.DoubleSide
  light.color.multiplyScalar(2.32)
  const panel = ceramic()
  const lifts = [-1, 1].map((side) => {
    const tower = group(root, side * 123, 0, -245)
    tower.rotation.y = -side * 0.405
    tower.name = side < 0 ? 'West Assembly' : 'East Assembly'
    buttresses(tower, metal, light, panel)
    return stack(tower, wall, metal, light, side, foliage)
  })
  return (time: number) => lifts.forEach((lift) => lift(time))
}
