import * as T from 'three'
import { random } from '../scene/random.ts'

// Reusable surface grain. The macro scratches on rails have physical scale,
// while the pressure suit uses a much finer weave and dark recessed seams.
let grain: T.DataTexture | undefined
export function grainMap() {
  if (grain) return grain
  const size = 512,
    bytes = new Uint8Array(size * size * 4),
    rng = random(78191)
  for (let i = 0; i < size * size; i++) {
    const v = rng()
    bytes[i * 4] = 255 * v
    bytes[i * 4 + 1] = Math.floor(255 * rng())
    bytes[i * 4 + 2] = Math.floor(255 * rng())
    bytes[i * 4 + 3] = 255
  }
  for (let i = 0; i < 1200; i++) {
    const x = Math.floor(rng() * size),
      y = Math.floor(rng() * size),
      w = 1 + rng() ** 5 * 53,
      a = rng() * (2 * Math.PI)
    for (let j = 0; j < w; j++) {
      const u = (x + Math.floor(j * Math.cos(a)) + size) % size,
        v = (y + Math.floor(j * Math.sin(a)) + size) % size
      bytes[(v * size + u) * 4 + 2] = 255
      bytes[(v * size + u) * 4 + 1] = 0
    }
  }
  const tex = new T.DataTexture(bytes, size, size)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  grain = tex
  return tex
}
