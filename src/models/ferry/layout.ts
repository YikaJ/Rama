import { FootprintIndex } from '../../scene/footprintIndex.ts'

// Metres in the actual GM-407 frame. +X is the boarding side, -Z the bow.
// Both the walk surface and the visible fittings use these same stations.
export const deck = {
  z: -8.88,
  apron: -5.765,
  main: -1.6,
  flight: 0.105,
  pilotDoor: -12.59,
  pedestal: -13.8,
  aft: 11.42,
  holdHalf: 2.7,
  portal: 1.04,
  rail: 1.02,
  apronEnd: 20.15,
}
// Shared by the landing feet, the tow-car shoes, and the pad clamps.
export const skid = {
  rows: [-11.07, 10.34],
  offset: (z: number) => (z < 0 ? 2.1 : 3.28),
  halfLength: 1.17,
  lipHeight: 0.23,
}
// The crew-door meshes are authored in flight-deck coordinates. Mounting
// the pair offsets both panels, including the handles on the cockpit side.
const mountZ = 0.17
export const crewDoor = {
  mountZ,
  travel: 0.608,
  front: -12.863 + mountZ,
  back: -12.641 + mountZ,
  get foreLimit() {
    return this.front - 0.025
  },
  aftLimit: deck.pilotDoor + 0.24,
}
export const gangway = { bottom: 14.2, top: 5.2, steps: 24 }
export const companionway = { bottom: -9.95, top: -12.42, steps: 10 }

// Cargo coordinates describe the outer envelope including the pallet/locks.
export const cargo = [
  { id: 'A1', x: -1.87, z: -4.45, w: 1.5, d: 3.48, h: 2.22, kind: 'reefer' },
  { id: 'B1', x: 1.91, z: -4.52, w: 1.39, d: 2.7, h: 1.32, kind: 'case' },
  { id: 'A2', x: -1.81, z: -1.15, w: 1.61, d: 2.28, h: 1.39, kind: 'case' },
  { id: 'B2', x: 1.84, z: 0.08, w: 1.57, d: 3.15, h: 2.52, kind: 'container' },
  { id: 'A3', x: -1.94, z: 3.36, w: 1.37, d: 3.25, h: 2.34, kind: 'container' },
  { id: 'B3', x: 1.87, z: 3.8, w: 1.51, d: 2.79, h: 1.35, kind: 'case' },
  { id: 'A4', x: -1.82, z: 7.89, w: 1.63, d: 3.12, h: 2.53, kind: 'container' },
  { id: 'B4', x: 1.85, z: 8.02, w: 1.47, d: 2.64, h: 2.04, kind: 'reefer' },
] as const

export type CargoPack = (typeof cargo)[number]
export const cargoIndex = new FootprintIndex<CargoPack>(3, 0.5)
for (const pack of cargo) cargoIndex.set(pack, pack)
const largeProbe: CargoPack[] = []

const clip = (n: number) => Math.min(1, Math.max(0, n))
function rise(pos: number, stairs: typeof gangway, stepped: boolean) {
  const f = clip((stairs.bottom - pos) / (stairs.bottom - stairs.top))
  return stepped ? Math.round(f * stairs.steps) / stairs.steps : f
}

// Continuous for the root and camera. The character's soles use the treads.
export function floorAt(x: number, z: number, stepped = false) {
  if (x >= gangway.bottom) return deck.apron
  if (x > gangway.top)
    return deck.apron + (deck.main - deck.apron) * rise(x, gangway, stepped)
  if (z <= companionway.top) return deck.flight
  if (z < companionway.bottom)
    return (
      deck.main + (deck.flight - deck.main) * rise(z, companionway, stepped)
    )
  return deck.main
}
export function ceilingAt(x: number, z: number) {
  if (x > 3.65) return 12
  if (z < -10.16) return z < -12.27 ? 2.18 : 2.32
  if (z < -9.82) return 0.74
  if (z > -7.69) return 1.61
  return 0.856
}

export type Clearances = {
  outer: boolean
  inner: boolean
  cockpit: boolean
  raised?: ReadonlySet<string>
}
export const radius = 0.374
export type GateId = 'outer' | 'inner' | 'cockpit'

// The controller, camera and close interlock use the same swept volume.
// The inner shutter has returns across BOTH branch openings. Its lower leaf
// carries the lobby floor, so nobody may stand on it during retraction.
export function inDoorway(id: GateId, x: number, z: number, r: number) {
  const dz = Math.abs(z - deck.z)
  if (id === 'outer') return x > 2.66 - r && x < 3.62 + r && dz < 1.03 + r
  if (id === 'cockpit')
    return (
      z > crewDoor.foreLimit - r &&
      z < crewDoor.aftLimit + r &&
      Math.abs(x) < 0.9 + r
    )
  return dz < 1.012 + r && (x < 0.273 + r || (x < 1.075 + r && dz > 0.827 - r))
}

// Capsule footprint against the deck plan. The camera queries the very same
// obstacles at its own height, including the opening and overhead door frame.
export function clearAt(
  x: number,
  z: number,
  r: number,
  gates: Clearances,
  eye?: number,
) {
  const dz = Math.abs(z - deck.z)
  if (
    eye !== undefined &&
    (eye < floorAt(x, z) + r || eye > ceilingAt(x, z) - r)
  )
    return false
  if (x >= gangway.bottom + r) return x <= deck.apronEnd - r && dz <= 2.36 - r
  if (x >= 3.62 + r) return dz <= deck.rail - r
  if (!gates.outer && inDoorway('outer', x, z, r)) return false
  if (!gates.inner && inDoorway('inner', x, z, r)) return false
  if (eye !== undefined && dz < 1.09 + r && x < -0.817 + r) return false
  if (z < deck.z - 0.755 + r) {
    if (z < crewDoor.aftLimit + r) {
      if (!gates.cockpit && inDoorway('cockpit', x, z, r)) return false
      // The operator can't walk onto the throttle pedestal. The camera can
      // back over it, inside the gap between the seats and above the grips.
      if (
        z < deck.pedestal + r + 0.1 &&
        (eye === undefined || eye < 1.09 + r || z < -15.12 + r)
      )
        return false
      return Math.abs(x) <= 0.558 - r
    }
    return Math.abs(x) <= 0.91 - r
  }
  if (z > deck.z + 0.755 - r) {
    if (z < -7.65 + r) return Math.abs(x) <= deck.portal - r
    if (z > deck.aft - 0.32 - r || Math.abs(x) > deck.holdHalf - r) return false
    const nearby =
      r <= cargoIndex.padding
        ? cargoIndex.cellAt(x, z)
        : cargoIndex.query(x - r, z - r, x + r, z + r, largeProbe)
    for (const box of nearby) {
      if (
        eye !== undefined &&
        eye > deck.main + box.h + 0.06 &&
        !gates.raised?.has(box.id)
      )
        continue
      const u = Math.max(0, Math.abs(x - box.x) - box.w / 2)
      const v = Math.max(0, Math.abs(z - box.z) - box.d / 2)
      if (u * u + v * v <= r * r) return false
    }
    return true
  }
  return x >= -0.94 + r && dz <= 0.755 - r
}

export type Walker = { x: number; z: number }
// Resolve along each axis in short substeps so running, diagonals and a slow
// frame cannot jump a door jamb. Preserve movement parallel to a blocked face.
export function advance(p: Walker, dx: number, dz: number, gates: Clearances, canStep = clearAt) {
  const n = Math.ceil(Math.hypot(dx, dz) / 0.045)
  for (let i = 0; i < n; i++) {
    const x = p.x + dx / n,
      z = p.z + dz / n
    if (canStep(x, p.z, radius, gates)) p.x = x
    if (canStep(p.x, z, radius, gates)) p.z = z
  }
}

export const approach = () => ({ x: 17.28, z: deck.z })
export const walkSpeed = 1.46,
  runSpeed = 3.65
export function location(p: Walker) {
  if (p.x >= gangway.bottom) return '07 号泊位'
  if (p.x > 3.61) return '登船梯'
  if (p.z < deck.pilotDoor) return '驾驶舱'
  if (p.z < companionway.bottom) return '驾驶舱舷梯'
  if (p.z > -7.65) return '货舱'
  return '登艇门厅'
}

// A tread, not a full flat-ground stride, is one step. Keep a common rhythm
// on the shallow boarding stairs and the steeper flight-deck companionway.
export function gaitAt(x: number, z: number) {
  const exterior = x > gangway.top - 1.12
  const stairs = exterior ? gangway : companionway
  const stride = (stairs.bottom - stairs.top) / stairs.steps
  const index = (stairs.bottom - (exterior ? x : z)) / stride
  const fraction = clip((Math.min(index, stairs.steps - index) + 2.5) / 2.5)
  return {
    exterior,
    stride,
    index,
    weight: fraction * fraction * (3 - 2 * fraction),
  }
}

export const defaultCadence = { walk: 2.5, run: 3.5 }
export type Cadence = typeof defaultCadence
export function paceAt(
  x: number,
  z: number,
  fast: boolean,
  rates = defaultCadence,
) {
  const { weight, stride } = gaitAt(x, z)
  const level = fast ? runSpeed : walkSpeed
  const cadence = fast ? rates.run : rates.walk
  return level + (stride * cadence - level) * weight
}
