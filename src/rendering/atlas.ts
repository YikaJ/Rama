import * as T from 'three'
import { frameSlice } from '../scene/residency.ts'

// Keep only one RGBA row in memory while building a single-channel mask.
// Paint in local cell coordinates. Each row is copied once and may yield.
export async function alphaAtlas(
  width: number,
  height: number,
  columns: number,
  count: number,
  paint: (ctx: CanvasRenderingContext2D, index: number) => void,
) {
  if (![width, height, columns, count].every((n) => Number.isInteger(n) && n > 0))
    throw new RangeError('Invalid atlas size')
  const stride = width * columns,
    rows = Math.ceil(count / columns)
  const data = new Uint8Array(stride * height * rows)
  const canvas = document.createElement('canvas')
  canvas.width = stride
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const checkpoint = frameSlice()
  try {
    for (let y = 0; y < rows; y++) {
      ctx.clearRect(0, 0, stride, height)
      for (let x = 0; x < columns; x++) {
        const id = y * columns + x
        if (id >= count) break
        ctx.save()
        ctx.translate(x * width, 0)
        paint(ctx, id)
        ctx.restore()
      }
      const row = ctx.getImageData(0, 0, stride, height).data
      const start = y * stride * height
      for (let i = 0; i < stride * height; i++) data[start + i] = row[4 * i + 3]
      await checkpoint()
    }
  } finally {
    canvas.width = canvas.height = 1
  }
  const map = new T.DataTexture(data, stride, height * rows, T.RedFormat)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
