import * as T from 'three'
import { Batch, canvas, flat, mesh, texture } from './kit'
import { finish } from './landscape'
import { fountainZ, lakeLiftX, liftZ, random } from './plan'
import { pumpX } from './listen'
import { parkMaps } from './ground'
import { label, stripe, type } from './rail/palette'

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
      const opening = !west && side === 1
      const spans = opening
        ? [
            [x, lakeLiftX - 2.25],
            [lakeLiftX + 2.25, x + 72],
          ]
        : [[x, x + 72]]
      for (const [a, b] of spans) {
        const center = (a + b) / 2,
          length = b - a
        wall.add(center, -0.245, z + side * 1.86, length, 0.336, 0.51, 0xd6cebb)
        trim.add(center, -0.043, z + side * 1.77, length, 0.057, 0.391, 0x596768)
        trim.add(center, -0.025, z + side * 1.58, length, 0.026, 0.025, 0xc1a56b)
        trim.add(center, 0.899, z + side * 1.96, length, 0.064, 0.103, 0xb79765)
        pipe.add(center, 0.951, z + side * 1.96, 0.034, length, 0.034, 0xd3b37c, 0, Math.PI / 2)
        trim.add(center, 0.128, z + side * 1.96, length, 0.217, 0.138, 0x52605e)
      }
      for (let k = 0; k < 32; k++) {
        if (opening && (k === 13 || k === 14)) continue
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
  // The east jetty joins the rail lift to the existing cross-lake path.
  const start = z + 1.54,
    end = liftZ - 2,
    pieces = 32,
    span = (end - start) / pieces
  for (let j = 0; j < pieces; j++) {
    const along = start + (j + 0.5) * span
    for (const s of [-1, 1]) {
      paving.add(
        lakeLiftX + s * 1.115,
        -0.093,
        along,
        2.225,
        0.135,
        span - 0.005,
        j % 2 ? 0xe1dfcd : 0xc5c9bc,
      )
      const x = lakeLiftX + s * 2.16
      trim.add(x, -0.081, along, 0.18, 0.165, span, 0x5c7477)
      trim.add(x, 0.51, along - span / 2, 0.069, 1.04, 0.053, 0x304651)
      trim.add(x, 1.03, along, 0.102, 0.056, span, 0xab9061)
      rail.add(x, 0.53, along, 0.019, 0.87, span - 0.032, 0x9bd1ce)
      if (j % 3 === 0) {
        glow.add(x - s * 0.063, 0.154, along - span / 2, 0.071, 0.37, 0.076, 0xffce80)
        pipe.add(x, -1.11, along, 0.17, 2.15, 0.17, 0x77979b)
      }
    }
    trim.add(lakeLiftX, -0.051, along, 0.143, 0.057, span - 0.007, 0xbd9a64)
  }
  // Low, backlit direction signs sit on the outside of the balustrade.
  // They face the walk from the lift and the return from the island.
  function fingerpost(x: number, z: number, yaw: number, arrow: string, name: string, en: string) {
    const nx = Math.sin(yaw),
      nz = Math.cos(yaw)
    const sign = label(1024, 224, (c) => {
      stripe(c, 0, 0, 1024, 224, '#103337')
      stripe(c, 0, 0, 8, 224, '#f7ce85')
      type(c, arrow, 113, 110, 132, 600, '#ffdb97', 'center')
      stripe(c, 216, 38, 2, 148, '#77948b')
      type(c, name, 260, 86, 80, 610, '#fff6dc', 'left', 742)
      type(c, en, 263, 167, 32, 520, '#bddbd3')
    })
    for (const s of [-1, 1]) {
      trim.add(x + nz * s * 0.92, 1.12, z - nx * s * 0.92, 0.068, 0.81, 0.068, 0x485f5d)
      trim.add(x + nz * s * 0.92, 1.16, z - nx * s * 0.92, 0.076, 0.036, 0.076, 0xceab69)
    }
    trim.add(x, 1.52, z, 2.65, 0.598, 0.114, 0x28484a, yaw)
    trim.add(x, 1.827, z, 2.69, 0.026, 0.128, 0xba9c60, yaw)
    sign.install(root, x + 0.062 * nx, 1.52, z + 0.062 * nz, 2.59, 0.566, yaw)
  }
  fingerpost(lakeLiftX, z - 1.969, 0, '←', '环岛步道 · 中央公园', 'ISLAND WALK    /    CENTRAL PARK')
  fingerpost(lakeLiftX - 2.18, z + 3.36, -Math.PI / 2, '→', '调蓄湖站', 'R04    /    RESERVOIR STATION')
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
