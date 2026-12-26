import { MathUtils } from 'three'
import type { PassageDoors } from './passageDoors'
import type { Group, Material } from 'three'
import { Parts, type V } from '../parts'
import { sign } from '../sign'
import { paint as c } from './finish'
import {
  deck,
  crewDoor,
  gangway,
  companionway,
  type Clearances,
} from './layout'

// The two flights climb along different axes. Tread centres also define foot
// placement. Moving parts on the sill are driven separately from the stairs.
function stairs(p: Parts, outer: boolean) {
  const { bottom, top, steps } = outer ? gangway : companionway
  const start = outer ? deck.apron : deck.main,
    end = outer ? deck.main : deck.flight
  const rise = (end - start) / steps,
    run = (bottom - top) / steps,
    width = outer ? deck.rail : 0.91
  const a = (i: number) => bottom - i * run
  const at = (x: number, h: number, s: number): V =>
    outer ? [x, h, deck.z + s] : [s, h, x]
  const box = (
    mat: Material,
    x: number,
    y: number,
    s: number,
    d: number,
    h: number,
    w: number,
  ) => p.box(mat, at(x, y, s), outer ? [d, h, w] : [w, h, d])
  for (let i = 1; i <= steps; i++) {
    const x = a(i),
      y = start + i * rise,
      span = i === steps ? run * 0.5 : run
    const mid = x + (i === steps ? run * 0.25 : 0)
    box(c.graphite, mid, y - rise * 0.51, 0, span, rise + 0.004, 2 * width)
    box(c.armor, mid, y - 0.018, 0, span - 0.003, 0.035, width * 2 - 0.096)
    box(
      c.steel,
      x + run * 0.5 - 0.021,
      y - 0.024,
      0,
      0.041,
      0.05,
      2 * width - 0.05,
    )
    for (let k = 0; k < 3; k++)
      box(
        c.tile,
        x + (0.27 - 0.104 * k) * run,
        y + 0.0003,
        0,
        0.014,
        0.002,
        2 * width - 0.24,
      )
    for (const s of [-1, 1]) {
      box(
        i % 4 ? c.gold : c.warm,
        x + run * 0.5 - 0.025,
        y - 0.029,
        s * (width - 0.16),
        0.054,
        0.062,
        0.24,
      )
      if (i % 3 === 0 || i === steps)
        p.strut(
          c.steel,
          at(x, y - 0.18, s * width),
          at(x, y + 0.91, s * width),
          0.033,
        )
    }
  }
  for (const s of [-1, 1]) {
    const line = (mat: Material, h: number, r: number) =>
      p.strut(
        mat,
        at(bottom, start + h, s * width),
        at(top, end + h, s * width),
        r,
        10,
      )
    line(c.armor, -0.12, 0.115)
    line(c.steel, 0.45, 0.023)
    line(c.copper, 0.93, 0.043)
    line(c.warm, 0.892, 0.009)
    box(c.titanium, bottom, start + 0.41, s * width, 0.105, 1.04, 0.109)
    box(c.warm, bottom, start + 0.931, s * width, 0.112, 0.068, 0.116)
  }
}

export function boardingStairs() {
  const p = new Parts()
  const { z, main, apron } = deck
  stairs(p, true)
  // Portable access platform with load-bearing legs and safety rails.
  const reach = gangway.top - 3.842
  p.box(
    c.graphite,
    [gangway.top - reach / 2, main - 0.128, z],
    [reach, 0.256, 2.15],
  )
  for (let i = 1; i < 12; i++)
    p.box(
      c.armor,
      [3.842 + (i * reach) / 12, main + 0.001, z],
      [0.075, 0.008, 1.85],
    )
  for (const s of [-1, 1]) {
    const at = z + s * deck.rail
    for (const x of [3.97, 5.17]) {
      p.box(
        c.armor,
        [x, (apron + main) / 2 + 0.36, at],
        [0.115, main - apron + 1.06, 0.115],
      )
      p.box(c.tile, [x, apron + 0.1, at], [0.45, 0.2, 0.42])
      p.box(c.gold, [x, main + 0.65, at], [0.13, 0.23, 0.13])
    }
    for (const y of [0.45, 0.93])
      p.strut(
        y > 0.6 ? c.copper : c.steel,
        [3.9, main + y, at],
        [5.2, main + y, at],
        0.035,
      )
    for (const x of [8.1, 11.2, 13.35]) {
      const y =
        main -
        ((x - gangway.top) / (gangway.bottom - gangway.top)) * (main - apron)
      p.box(c.armor, [x, (y + apron) / 2, at], [0.113, y - apron, 0.123])
      p.box(c.tile, [x, apron + 0.08, at], [0.42, 0.16, 0.43])
      p.strut(c.titanium, [x, apron + 0.18, at], [x - 2.6, y + 1.18, at], 0.062)
    }
    p.strut(c.titanium, [5.19, apron + 0.13, at], [3.98, main - 0.1, at], 0.057)
  }
  return fixedBoardingLane(p)
}

// Fixed on the apron even when the articulated steps are stowed.
export function fixedBoardingLane(p: Parts, entry?: number) {
  const { z, apron } = deck
  const edge = gangway.bottom + 0.1
  const apronEnd = entry === undefined ? deck.apronEnd : 2 * entry - edge
  const center = (edge + apronEnd) / 2
  for (const s of [-1, 1]) {
    const at = z + s * deck.rail
    const lane = z + s * 2.36
    const posts =
      entry !== undefined && s === 1
        ? [edge, entry - 1.16, entry + 1.16, apronEnd]
        : [edge, center, apronEnd]
    for (const x of posts) {
      p.box(c.graphite, [x, apron + 0.54, lane], [0.12, 1.08, 0.12])
      p.box(c.warm, [x, apron + 1.05, lane], [0.13, 0.027, 0.13])
    }
    for (const h of [0.37, 0.97]) {
      for (let i = 0; i < posts.length - 1; i++) {
        if (posts.length === 4 && i === 1) continue
        p.strut(
          c.gold,
          [posts[i], apron + h, lane],
          [posts[i + 1], apron + h, lane],
          0.035,
        )
      }
      p.strut(c.steel, [edge, apron + h, lane], [edge, apron + h, at], 0.032)
      if (entry !== undefined)
        p.strut(
          c.steel,
          [apronEnd, apron + h, lane],
          [apronEnd, apron + h, at],
          0.032,
        )
    }
    p.box(
      c.gold,
      [center, apron + 0.006, z + s * 1.3],
      [apronEnd - edge - 0.08, 0.008, 0.058],
    )
  }
  if (entry !== undefined) return p.build('shared boarding gate')
  p.box(c.graphite, [apronEnd + 0.09, apron + 0.4, z], [0.2, 0.8, 4.82])
  p.box(c.gold, [apronEnd + 0.09, apron + 0.806, z], [0.2, 0.026, 4.82])
  const group = p.build('07 boarding stairs')
  sign(
    group,
    '07   /   GM–407',
    2.26,
    0.35,
    [edge + 1.09, apron + 0.014, z],
    [-Math.PI / 2, 0, Math.PI / 2],
  )
  return group
}

export function passage() {
  const p = new Parts()
  const { z, main } = deck
  stairs(p, false)
  // Short boarding threshold fills the recessed plug track once clear.
  const step = new Parts()
  step.box(c.armor, [3.253, main - 0.008, z], [1.193, 0.012, 1.5])
  for (const x of [2.754, 3.232, 3.778])
    step.box(c.gold, [x, main - 0.001, z], [0.044, 0.004, 1.5])
  // Bridge the two fixed landings up to the moving pressure shutter.
  for (const s of [-1, 1]) {
    p.box(c.armor, [0, main - 0.037, z + s * 1.041], [1.92, 0.072, 0.342])
    p.box(c.gold, [0, main - 0.002, z + s * 0.937], [1.82, 0.006, 0.042])
    p.box(c.titanium, [s * 0.262, main - 0.043, z], [0.003, 0.063, 1.735])
  }
  // Pressure-isolated port access opposite the active starboard entrance.
  p.box(c.graphite, [-1.01, -0.36, z], [0.14, 2.57, 2.148])
  p.box(c.cream, [-0.937, -0.32, z], [0.04, 2.36, 1.75])
  p.box(c.armor, [-0.89, 0.433, z], [0.067, 0.625, 1.69])
  p.box(c.cavity, [-0.848, 0.433, z], [0.032, 0.56, 1.61])
  for (const s of [-1, 1]) {
    p.box(c.titanium, [-0.91, -0.318, z + s * 0.82], [0.1, 2.51, 0.075])
    p.box(c.gold, [-0.845, -0.851, z + s * 0.72], [0.04, 0.38, 0.092])
    p.box(c.tile, [s * 0.731, main - 0.061, z], [0.94, 0.091, 2.18])
    p.box(c.graphite, [s * 1.113, -0.359, z + s * 1.018], [0.12, 2.52, 0.18])
    // Flight deck companionway skins and grab rails.
    p.box(c.armor, [s * 1.067, 0.363, -11.212], [0.185, 4.07, 2.645])
    for (let j = 0; j < 5; j++) {
      const t = j / 5,
        yy = -0.674 + t * 1.76,
        zz = -10.192 - j * 0.502
      p.box(
        c.cream,
        [s * 0.954, (2.314 + yy - 0.83) / 2, zz],
        [0.043, 2.314 - yy + 0.83, 0.483],
      )
      p.box(c.tile, [s * 0.927, yy - 0.07, zz], [0.03, 0.83, 0.486])
      p.box(c.phosphor, [s * 0.909, yy - 0.399, zz], [0.009, 0.029, 0.32])
      p.box(c.armor, [s * 0.918, 1.845, zz], [0.036, 0.056, 0.484])
    }
    for (const j of [-1, 1]) {
      p.box(c.armor, [s * 1.086, -0.335, z + j * 1.031], [0.18, 2.54, 0.27])
      p.box(c.phosphor, [s * 0.984, -0.32, z + j * 1.022], [0.023, 1.96, 0.03])
      p.box(
        c.steel,
        [s * 0.884, main + 0.004, z + j * 0.966],
        [0.17, 0.009, 0.12],
      )
    }
    p.box(c.graphite, [s * 0.827, 1.23, -12.405], [0.522, 2.32, 0.109])
    p.box(c.phosphor, [s * 0.586, 1.108, -12.341], [0.025, 1.886, 0.023])
    p.box(c.gold, [s * 0.666, 0.43, -12.34], [0.036, 0.69, 0.018])
  }
  p.box(c.armor, [0, 2.41, -11.214], [2.214, 0.12, 2.67])
  for (const a of [-10.41, -11.83]) {
    p.box(c.tile, [0, 2.313, a], [1.82, 0.109, 0.352])
    p.box(c.white, [0, 2.251, a], [1.35, 0.021, 0.154])
  }
  p.box(c.graphite, [0, 2.235, -12.41], [2.196, 0.18, 0.209])
  // A fixed lintel and return above the foot of each flight.
  p.box(c.graphite, [0, 1.679, -9.954], [2.196, 1.57, 0.147])
  p.box(c.armor, [0, 0.835, -9.994], [2.035, 0.146, 0.242])
  p.box(c.gold, [0, 0.754, -9.976], [1.82, 0.026, 0.065])
  p.box(c.armor, [0, 1.381, -7.823], [2.21, 0.998, 0.26])
  p.box(c.white, [0, 0.871, -7.777], [1.62, 0.027, 0.142])
  // Recessed controls stay fixed clear of the two return panels. They
  // remain usable after the pressure leaf disappears into its pocket.
  for (const side of [-1, 1]) {
    const x = side > 0 ? 2.387 : 1.315
    p.box(
      c.graphite,
      [x, -0.327, z + side * 0.838],
      [0.186, 0.336, 0.074],
      [0, 0, 0],
      0.013,
    )
    p.box(c.steel, [x, -0.327, z + side * 0.799], [0.162, 0.306, 0.01])
    p.box(c.cavity, [x, -0.327, z + side * 0.787], [0.143, 0.268, 0.018])
    p.box(c.green, [x, -0.241, z + side * 0.775], [0.094, 0.016, 0.007])
    for (let k = 0; k < 3; k++)
      p.box(
        c.armor,
        [x, -0.318 - k * 0.041, z + side * 0.772],
        [0.091, 0.022, 0.011],
      )
  }
  const group = p.build('transfer lobby')
  const sill = step.build('retractable sill')
  group.add(sill)
  const orient: V = [0, Math.PI / 2, 0]
  sign(group, '←  货舱      驾驶舱  →', 1.43, 0.199, [-0.826, 0.503, z], orient)
  sign(
    group,
    'CARGO    /    FLIGHT DECK',
    1.34,
    0.104,
    [-0.826, 0.308, z],
    orient,
    '#9ce1fa',
  )
  sign(
    group,
    '01L    /    LOCKED',
    0.883,
    0.091,
    [-0.91, -0.816, z],
    orient,
    '#16212c',
  )
  sign(group, '驾驶舱   /   FLIGHT DECK', 1.45, 0.165, [0, 1.121, -9.871])
  sign(group, '01R     /     EXIT', 1.23, 0.178, [0, 1.238, -7.684])
  return group
}

// Set the three clearances from the same translations used by the meshes.
// They are local to a pressurised berth, independent of flight preview actions.
export function cabinDoors(ship: Group, lobby: Group) {
  const sill = lobby.getObjectByName('retractable sill')!
  const upper = ship.getObjectByName('transfer upper')!
  const lower = ship.getObjectByName('transfer lower')!
  const left = ship.getObjectByName('cockpit left')!
  const right = ship.getObjectByName('cockpit right')!
  const clear: Clearances = { outer: false, inner: false, cockpit: false }
  function apply(outer: number, inner: number, pilot: number) {
    const lift = MathUtils.smoothstep(inner, 0, 1)
    sill.position.y = -0.045 * (1 - MathUtils.smoothstep(outer, 0.94, 1))
    upper.position.y = 1.297 * lift
    lower.position.y = (deck.main + 0.33) * lift
    right.position.x = crewDoor.travel * MathUtils.smoothstep(pilot, 0, 1)
    left.position.x = -right.position.x
    clear.outer = outer >= 1
    clear.inner = inner >= 1
    clear.cockpit = pilot >= 1
  }
  function publish({ outer, inner, cockpit }: PassageDoors) {
    apply(outer.amount, inner.amount, cockpit.amount)
    // Closing is effective on acceptance, even in a zero-delta frame.
    clear.outer = outer.open
    clear.inner = inner.open
    clear.cockpit = cockpit.open
  }
  return { clear, apply, publish }
}
