import * as T from 'three'
import { radius, rings, tau } from '../plan.ts'
import { bayCount, railRadius } from './network.ts'

// The city pass draws every loop, including the active line. A single
// indexed sweep closes the final bay onto vertex row zero. The close pass
// adds sleepers, edges and rail hardware along the same centre line.
const profile = [
  [-5.25, 2.11, 0x334354],
  [-5.25, 1.27, 0x90a4ac],
  [-4.96, 1.27, 0xffdf90],
  [-4.94, 0.91, 0xffe6ad],
  [-4.5, 0.91, 0xd9efed],
  [-4.43, 1.36, 0x344958],
  [-0.15, 1.36, 0x1b2931],
  [0, 0.69, 0xa4ccd0],
  [0.15, 1.36, 0x203441],
  [4.43, 1.36, 0x394854],
  [4.5, 0.91, 0xe2f8f4],
  [4.94, 0.91, 0xeffbf7],
  [4.96, 1.27, 0x9ebbb8],
  [5.25, 1.27, 0x99acaa],
  [5.25, 2.11, 0x354350],
] as const
export const sectionSize = profile.length
export function ringGeometry(distant = false) {
  // At kilometre scale group three bays into one and retain the edges,
  // underside and divider. The authored mesh still drives the inspector.
  const shape = distant ? [0, 1, 5, 7, 9, 13, 14].map((i) => profile[i]) : profile
  const spans = distant ? Math.round(bayCount / 3) : bayCount
  const row = shape.length
  const g = new T.BufferGeometry()
  const positions = new Float32Array(3 * spans * row)
  const colors = new Float32Array(positions.length)
  const indices = new Uint16Array(6 * spans * row)
  const tints = shape.map(([, , c]) => new T.Color(c))
  for (let i = 0; i < spans; i++) {
    const a = (tau * i) / spans,
      sin = Math.sin(a),
      cos = Math.cos(a)
    const next = (i + 1) % spans
    for (let j = 0; j < row; j++) {
      const k = (j + 1) % row
      const [z, below] = shape[j]
      const v = i * row + j,
        right = i * row + k,
        opposite = next * row + j
      const radial = railRadius + below
      positions[3 * v] = radial * sin
      positions[3 * v + 1] = radius - radial * cos
      positions[3 * v + 2] = z
      tints[j].toArray(colors, v * 3)
      indices.set([v, opposite, right, right, opposite, next * row + k], v * 6)
    }
  }
  g.setAttribute('position', new T.BufferAttribute(positions, 3))
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  g.setIndex(new T.BufferAttribute(indices, 1))
  return g
}

export function orbitalTracks(parent: T.Group, distant = false) {
  const track = new T.InstancedMesh(
    ringGeometry(distant),
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
    rings.length,
  )
  track.name = 'Rama • continuous ring guideways'
  const tr = new T.Matrix4()
  rings.forEach((a, i) => track.setMatrixAt(i, tr.makeTranslation(0, 0, -a)))
  parent.add(track)
  return track
}
