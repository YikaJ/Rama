import { MathUtils } from 'three'
import type { CameraSpace } from './scene/followCamera'
import { clearAt, deck, floorAt, type Clearances } from './models/ferry/layout'

const { smoothstep } = MathUtils
// Only the ship knows where its landing, cockpit and low lintel are.
// The shared camera still performs collision probes and shoulder recovery.
export const boardingSpace: CameraSpace<Clearances> = {
  floorAt,
  clearAt,
  directLook: false,
  frame(p, aim, limits) {
    // At the junction route a half turn through the opening on the right.
    if (Math.abs(limits.turn) > 2.68 && Math.abs(p.z - deck.z) < 1.16 && Math.abs(Math.cos(aim)) > 0.9)
      limits.turn = Math.abs(limits.turn) * (Math.cos(aim) < 0 ? 1 : -1)
    const front = smoothstep(-p.z, 9.45, 12.52)
    const inside = 1 - smoothstep(p.x, 2.84, 5.17)
    const lobby = inside * (1 - smoothstep(Math.abs(p.z - deck.z), 0.55, 2.55))
    const lintel = smoothstep(-p.z, 10.32, 11.34) * (1 - smoothstep(-p.z, 12.03, 13.21))
    limits.boom -= 0.86 * front + 0.51 * lobby + 0.795 * lintel
    limits.shoulder -= 0.185 * front + 0.12 * lobby
    limits.height += 0.14 * front
  },
}
