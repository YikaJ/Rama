import * as T from 'three'
import { Batch, canvas, flat, mesh, texture } from './kit'
import { finish } from './landscape'
import { fountainZ, random } from './plan'
import { pumpX } from './listen'
import { parkMaps } from './ground'

// The two approaches span the reservoir. The west span has an inspection
// well at station 76, above the independent return from the island.
export function bridges(root: T.Group) {
  const { slab, relief, arm } = parkMaps()
  const paving = new Batch(
    undefined,
    new T.MeshStandardMaterial({
      map: slab,
      normalMap: relief,
      roughnessMap: arm,
      normalScale: new T.Vector2(0.39, 0.39),
    }),
  )
  const trim = new Batch(undefined, finish('metal'))
  const rail = new Batch(
    undefined,
    new T.MeshStandardMaterial({
      color: 0xe4f4ff,
      transparent: true,
      opacity: 0.17,
      metalness: 0.3,
      roughness: 0.19,
      depthWrite: false,
    }),
  )
  const pipe = new Batch(new T.CylinderGeometry(1, 1, 1, 16), finish('metal'))
  const glow = new Batch(undefined, flat(0xffebba))
  const wall = new Batch(undefined, finish('limestone'))
  const r = random(431)
  const z = fountainZ
  for (const x of [46, 238]) {
    const west = x < 100
    for (const side of [-1, 1]) {
      wall.add(x + 36, -0.245, z + side * 1.86, 72, 0.336, 0.51, 0xd6cebb)
      trim.add(x + 36, -0.043, z + side * 1.77, 72, 0.057, 0.391, 0x596768)
      trim.add(x + 36, -0.025, z + side * 1.58, 72, 0.026, 0.025, 0xc1a56b)
      trim.add(x + 36, 0.899, z + side * 1.96, 72, 0.064, 0.103, 0xb79765)
      pipe.add(x + 36, 0.951, z + side * 1.96, 0.034, 72, 0.034, 0xd3b37c, 0, Math.PI / 2)
      trim.add(x + 36, 0.128, z + side * 1.96, 72, 0.217, 0.138, 0x52605e)
      for (let k = 0; k < 32; k++) {
        const u = x + 2.25 * k
        trim.add(u, 0.484, z + side * 1.96, 0.062, 0.869, 0.092, 0x344e57)
        trim.add(u, 0.279, z + side * 1.96, 0.098, 0.28, 0.135, 0xab8950)
        rail.add(u + 1.125, 0.542, z + side * 1.96, 2.191, 0.611, 0.023, 0x7fc3cb)
        if (k % 3 === 0) glow.add(u, 0.157, z + side * 1.884, 0.44, 0.055, 0.023, 0xffdb98)
      }
    }
    for (let i = 0; i < 72; i++) {
      const u = x + i + 0.5
      const well = west && Math.abs(u - pumpX) < 2
      const center = well ? 0.52 : 0.269
      if (!well) {
        trim.add(u, -0.11, z, 0.991, 0.151, 0.59, 0x465356)
        for (let k = -2; k <= 2; k++) trim.add(u, -0.022, z + 0.113 * k, 0.976, 0.016, 0.081, 0x8a775a)
      }
      for (const s of [-1, 1]) {
        const w = 1.541 - center
        paving.add(
          u,
          -0.094,
          z + s * (center + w * 0.5),
          0.994,
          0.136,
          w,
          r() < 0.5 ? 0xd8d4bc : 0xbebfba,
        )
        trim.add(u, -0.044, z + s * center, 0.996, 0.043, 0.036, 0xa0865a)
        if (i % 4 === 1) glow.add(u, -0.018, z + s * 1.76, 0.67, 0.018, 0.031, 0xffeed0)
      }
    }
  }
  trim.add(pumpX, -0.546, z, 4.02, 0.05, 1.16, 0x182628)
  for (const side of [-1, 1]) {
    trim.add(pumpX, -0.297, z + side * 0.532, 4.02, 0.465, 0.051, 0x27383c)
    pipe.add(
      pumpX,
      -0.292,
      z + side * 0.22,
      0.118,
      4.01,
      0.118,
      side === 1 ? 0x5a8c86 : 0x9e7041,
      0,
      Math.PI / 2,
    )
    for (let j = -3; j <= 3; j++)
      pipe.add(pumpX + j * 0.56, -0.291, z + side * 0.22, 0.151, 0.084, 0.151, 0xb7b5a2, 0, Math.PI / 2)
  }
  for (let j = -24; j <= 24; j++) trim.add(pumpX + j * 0.082, -0.05, z, 0.037, 0.058, 1.031, 0x566c6c)
  const pilot = new Batch(undefined, flat(0x61dcce))
  for (const s of [-1, 1]) pilot.add(pumpX, -0.15, z + s * 0.405, 3.83, 0.014, 0.045, 0xffffff)
  const panel = canvas(768, 150)
  panel.fillStyle = '#233432'
  panel.fillRect(0, 0, 768, 150)
  panel.fillStyle = '#dcd3bc'
  panel.font = '500 48px "PingFang SC", sans-serif'
  panel.fillText('调蓄回水   /   02', 30, 95)
  panel.font = '34px monospace'
  panel.fillText('RESERVOIR  •  B', 424, 96)
  const sign = mesh(
    root,
    new T.PlaneGeometry(1.479, 0.288),
    new T.MeshStandardMaterial({ map: texture(panel) }),
    pumpX,
    0.65,
    z - 1.923,
  )
  sign.receiveShadow = true
  const lamp = pilot.build(root)
  for (const b of [wall, paving, pipe, trim]) b.build(root, true)
  rail.build(root)
  glow.build(root)
  return (t: number) => {
    const mat = lamp.material as T.MeshBasicMaterial
    mat.color.setHex(0x68cfc3).multiplyScalar(0.94 + 0.38 * Math.sin(t * 5.7))
  }
}
