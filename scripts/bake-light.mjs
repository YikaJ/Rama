import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, renameSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { hallPlan } from '../src/rama/hall/plan.ts'
import { parkPlan } from '../src/rama/parkPlan.ts'
import { lightCharts, lightingKey } from '../src/lighting/layout.ts'

const spp = Number(process.argv[2] ?? 768)
if (!Number.isInteger(spp) || spp < 1 || spp > 8192) throw Error('Expected samples per texel in [1,8192]')
const temp = mkdtempSync(join(tmpdir(), 'gm-transport-'))
function bake(scene, name) {
  const { charts, width, height } = lightCharts(scene)
  const count = scene.count
  const source = join(temp, 'scene.txt'),
    target = join(temp, 'map.bin')
  const lines = [
    [
      width,
      height,
      ...count,
      5,
      scene.solids.length,
      charts.length,
      ...scene.origin,
      ...scene.spacing,
      ...scene.sun,
      ...scene.power,
      ...scene.sky,
    ],
  ]
  for (const b of scene.solids) lines.push([...b.p, ...b.size, ...b.diffuse, ...b.radiance])
  for (const c of charts) lines.push([c.block, c.axis, c.sign, c.u, c.v, c.x, c.y, c.w, c.h])
  writeFileSync(source, lines.map((l) => l.join(' ')).join('\n'))
  execFileSync(join(temp, 'trace'), [source, target, String(spp)], { stdio: 'inherit' })
  const data = readFileSync(target)
  if (data.length !== 4 * (width * height + 6 * count[0] * count[1] * count[2]))
    throw Error('Invalid bake length')
  const header = Buffer.alloc(36)
  ;[0x474d4901, lightingKey(scene), width, height, ...count, spp, 5].forEach((v, i) =>
    header.writeUInt32LE(v, i * 4),
  )
  const compact = gzipSync(Buffer.concat([header, data]), { level: 9 })
  mkdirSync('public/rama', { recursive: true })
  writeFileSync(name + '.part', compact)
  renameSync(name + '.part', name)
  console.log(name, compact.length, 'bytes')
}
try {
  execFileSync(
    process.env.CXX || 'c++',
    ['-std=c++17', '-O3', '-pthread', '-DNDEBUG', 'scripts/irradiance.cpp', '-o', join(temp, 'trace')],
    { stdio: 'inherit' },
  )
  if (process.argv[3] !== 'park') bake(hallPlan, 'public/rama/hall.rgi')
  if (process.argv[3] !== 'hall') bake(parkPlan(), 'public/rama/park.rgi')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
