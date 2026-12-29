// Offline import of the CC0 sources listed in public/rama/CREDITS.md.
// node --experimental-strip-types scripts/prepare-grove.mjs DIRECTORY containing <id>.gltf and <id>.bin.
// The GLB packs normalised woody meshes, progressively thinned leaf anchors
// and the small ground plants. Runtime placement never downloads the sources.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { MeshoptSimplifier as decimate, MeshoptEncoder as encoder } from 'meshoptimizer'
import { random } from '../src/rama/plan.ts'

await Promise.all([decimate.ready, encoder.ready])
decimate.useExperimentalFeatures = true
const source = process.argv[2]
assert.ok(source, 'Pass the directory containing the original glTF buffers')
const treeIds = ['jacaranda_tree', 'tree_small_02', 'island_tree_02']
const document = {
  asset: { version: '2.0', generator: 'Rama park | CC0 Poly Haven' },
  scene: 0,
  scenes: [{ nodes: [] }],
  nodes: [],
  meshes: [],
  accessors: [],
  bufferViews: [],
  extensionsUsed: ['EXT_meshopt_compression'],
  extensionsRequired: ['EXT_meshopt_compression'],
  buffers: [
    { byteLength: 0 },
    { byteLength: 0, extensions: { EXT_meshopt_compression: { fallback: true } } },
  ],
}
const parts = []
const quant = (n, q) => Math.round(n * q) / q
const dataTypes = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const sizes = { VEC2: 2, VEC3: 3, VEC4: 4, SCALAR: 1 }
function read(id) {
  const file = JSON.parse(fs.readFileSync(path.join(source, id + '.gltf')))
  const raw = fs.readFileSync(path.join(source, id + '.bin'))
  assert.equal(file.buffers[0].byteLength, raw.length)
  function get(key) {
    const a = file.accessors[key],
      v = file.bufferViews[a.bufferView]
    const T = dataTypes[a.componentType],
      size = sizes[a.type]
    assert.ok(!v.byteStride || v.byteStride === size * T.BYTES_PER_ELEMENT)
    return new T(raw.buffer, raw.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), a.count * size)
  }
  return file.meshes.flatMap((m) =>
    m.primitives.map((p) => ({
      name: file.materials[p.material].name,
      xyz: get(p.attributes.POSITION),
      normal: get(p.attributes.NORMAL),
      uv: get(p.attributes.TEXCOORD_0),
      indices: get(p.indices),
      height: file.accessors[p.attributes.POSITION].max[1],
    })),
  )
}

function write(name, p, n, uv, idx) {
  const position = Float32Array.from(p, (x) => quant(x, 32768))
  const normal = Float32Array.from(n, (x) => quant(x, 256))
  const tc = Float32Array.from(uv, (x) => quant(x, 4096))
  const count = position.length / 3
  const min = [Infinity, Infinity, Infinity],
    max = min.map((v) => -v)
  for (let i = 0; i < position.length; i++) {
    min[i % 3] = Math.min(min[i % 3], position[i])
    max[i % 3] = Math.max(max[i % 3], position[i])
  }
  function attach(data, type, bounds = {}) {
    const index = type === 'SCALAR',
      size = sizes[type] * 4,
      n = data.length / sizes[type]
    const raw = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
    const mode = index ? 'TRIANGLES' : 'ATTRIBUTES'
    const packed = encoder.encodeGltfBuffer(raw, n, size, mode)
    const [target, fallback] = document.buffers
    document.bufferViews.push({
      buffer: 1,
      byteOffset: fallback.byteLength,
      byteLength: raw.length,
      target: index ? 34963 : 34962,
      extensions: {
        EXT_meshopt_compression: {
          buffer: 0,
          byteLength: packed.byteLength,
          byteOffset: target.byteLength,
          count: n,
          byteStride: size,
          mode,
        },
      },
    })
    fallback.byteLength += raw.length
    const pad = (4 - (packed.length % 4)) % 4
    parts.push(Buffer.from(packed), Buffer.alloc(pad))
    target.byteLength += packed.byteLength + pad
    document.accessors.push({
      bufferView: document.bufferViews.length - 1,
      componentType: index ? 5125 : 5126,
      type,
      count: n,
      ...bounds,
    })
    return document.accessors.length - 1
  }
  const attributes = {
    POSITION: attach(position, 'VEC3', { min, max }),
    NORMAL: attach(normal, 'VEC3'),
    TEXCOORD_0: attach(tc, 'VEC2'),
  }
  const primitive = idx
    ? { attributes, indices: attach(idx, 'SCALAR'), mode: 4 }
    : { attributes, mode: 0 }
  document.scenes[0].nodes.push(document.nodes.length)
  document.nodes.push({ name, mesh: document.meshes.length })
  document.meshes.push({ primitives: [primitive] })
  console.log(name, count, idx ? idx.length / 3 : 'anchors')
}

// The double-sided scan includes intersecting seams. If the error-bound
// simplifier cannot collapse those vertices, cluster the remaining tips in
// a metric grid and keep the finest spacing within the triangle budget.
function clusters(input, xyz, size) {
  const remap = new Int32Array(xyz.length / 3).fill(-1)
  const keys = new Map(),
    out = []
  const lookup = (i) => {
    if (remap[i] >= 0) return remap[i]
    const key =
      Math.round(xyz[3 * i] / size) * 16777216 +
      Math.round(xyz[3 * i + 1] / size) * 4096 +
      Math.round(xyz[3 * i + 2] / size)
    if (!keys.has(key)) keys.set(key, i)
    return (remap[i] = keys.get(key))
  }
  for (let j = 0; j < input.length; j += 3) {
    const a = lookup(input[j]),
      b = lookup(input[j + 1]),
      c = lookup(input[j + 2])
    if (a !== b && b !== c && c !== a) out.push(a, b, c)
  }
  return Uint32Array.from(out)
}
function reduce(spec, name, height, budget) {
  const { indices, xyz, uv, normal } = spec
  const input = Uint32Array.from(indices)
  let [idx] = decimate.simplify(input, xyz, 3, Math.min(input.length, budget * 3), 0.12, ['Prune'])
  if (!idx.length || idx.length < budget * 0.9) {
    ;[idx] = decimate.simplify(input, xyz, 3, Math.min(input.length, budget * 3), 0.014, ['Prune'])
    ;[idx] = decimate.simplify(idx, xyz, 3, Math.min(idx.length, budget * 3), 0.05, ['Prune'])
  }
  if (idx.length > budget * 3.42) {
    const original = idx
    let lo = height * 0.00043,
      hi = height * 0.179
    for (let j = 0; j < 11; j++) {
      const d = (lo + hi) * 0.5
      const test = clusters(original, xyz, d)
      if (test.length > budget * 3) lo = d
      else {
        idx = test
        hi = d
      }
    }
  }
  if (!idx.length) throw Error(name + ' is empty')
  const [remap, count] = decimate.compactMesh(idx)
  const p = new Float32Array(count * 3),
    n = new Float32Array(count * 3),
    tc = new Float32Array(count * 2)
  for (let j = 0; j < remap.length; j++) {
    const k = remap[j]
    if (k >= count) continue
    for (let a = 0; a < 3; a++) {
      p[3 * k + a] = xyz[3 * j + a] / height
      n[3 * k + a] = normal[3 * j + a]
    }
    tc[2 * k] = uv[2 * j]
    tc[2 * k + 1] = 1 - uv[2 * j + 1]
  }
  if (idx.length) write(name, p, n, tc, idx)
}

// Connected components preserve each real spray's location. In contrast to
// thinning by index, progressive voxel sampling retains the broken silhouette.
function crown({ xyz, indices, normal, height }, name) {
  const r = random(2027)
  const count = xyz.length / 3
  const parent = Uint32Array.from({ length: count }, (_, i) => i)
  function head(i) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (let i = 0; i < indices.length; i += 3) {
    const root = head(indices[i])
    parent[head(indices[i + 1])] = root
    parent[head(indices[i + 2])] = root
  }
  const leaves = []
  const groups = new Map()
  for (let j = 0; j < count; j++) {
    const key = head(j)
    let f = groups.get(key)
    if (!f) {
      f = { p: [0, 0, 0], n: [0, 0, 0], k: 0 }
      groups.set(key, f)
      leaves.push(f)
    }
    f.k++
    for (let c = 0; c < 3; c++) {
      f.p[c] += xyz[3 * j + c] / height
      f.n[c] += normal[3 * j + c]
    }
  }
  for (let j = leaves.length - 1; j > 0; j--) {
    const k = Math.floor((j + 1) * r())
    ;[leaves[k], leaves[j]] = [leaves[j], leaves[k]]
  }
  const N = 48,
    voxels = new Float32Array(N ** 3)
  const key = (x, y, z) => x + N * y + N * N * z
  for (const f of leaves) {
    f.p = f.p.map((x) => x / f.k)
    f.n = f.n.map((x) => x / Math.max(0.001, Math.hypot(...f.n)))
    f.grid = f.p.map((x, i) => Math.floor((x + (i === 1 ? 0.12 : 0.86)) * N * 0.583))
    voxels[key(...f.grid)] += 1
  }
  const chosen = []
  for (const step of [6, 11, 18, 27, 42, 72, 133, 256]) {
    const occupied = new Set()
    for (const f of leaves) {
      const [a, b, c] = f.p.map((x) => Math.floor((x + 1) * step))
      const k = (a * 1024 + b) * 1024 + c
      if (occupied.has(k)) continue
      occupied.add(k)
      if (f.used) continue
      f.used = true
      chosen.push(f)
    }
  }
  // Integrate unoccluded sky through the measured leaf density above each
  // sample. A directional sun shadow is applied separately at runtime.
  const p = [],
    n = [],
    uv = []
  for (const f of chosen.slice(0, 18432)) {
    const [x, y, z] = f.grid
    let blocked = 0
    for (let d = 1; d < 17; d++) {
      if (y + d >= N) break
      const spread = Math.ceil(0.4 * d)
      for (let j = 0; j < 12; j++) {
        const u = Math.round(x + (r() * 2 - 1) * spread),
          v = Math.round(z + (r() * 2 - 1) * spread)
        if (u >= 0 && u < N && v >= 0 && v < N) blocked += voxels[key(u, y + d, v)]
      }
    }
    const sky = Math.exp((-blocked * 141) / leaves.length)
    p.push(...f.p)
    n.push(...f.n)
    uv.push(sky, r())
  }
  write(name, p, n, uv)
}

for (const [i, id] of treeIds.entries()) {
  const specs = read(id)
  const foliage = specs.find((s) => s.name.endsWith('_leaves'))
  const trunk = specs.find((s) => s.name === id || s.name.endsWith('_trunk'))
  const branches = specs.find((s) => s.name.endsWith('_branches'))
  // The Jacaranda exports each bark triangle twice with opposite winding.
  // Keep one side so the simplifier can walk across manifold edges.
  if (!i) {
    const v = trunk.xyz,
      ids = trunk.indices,
      seen = new Set(),
      set = []
    const verts = new Map(),
      remap = new Uint32Array(v.length / 3)
    for (let k = 0; k < v.length; k += 3) {
      const key = [v[k], v[k + 1], v[k + 2]].join()
      if (!verts.has(key)) verts.set(key, k / 3)
      remap[k / 3] = verts.get(key)
    }
    for (let k = 0; k < ids.length; k += 3) {
      const a = remap[ids[k]],
        b = remap[ids[k + 1]],
        c = remap[ids[k + 2]]
      const key = [a, b, c].sort((u, v) => u - v).join()
      if (seen.has(key)) continue
      set.push(a, b, c)
      seen.add(key)
    }
    trunk.indices = set
  }
  for (const [j, n] of [5100, 1580, 394].entries())
    reduce(trunk, 'trunk' + i + '_' + j, foliage.height, n)
  for (const [j, n] of [13300, 3140, 630].entries())
    reduce(branches, 'limb' + i + '_' + j, foliage.height, n)
  crown(foliage, 'leaves' + i)
}
for (const [id, short, indices, budget] of [
  ['fern_02', 'fern', [0, 2], 496],
  ['grass_medium_02', 'tuft', [2, 3], 224],
  ['shrub_03', 'shrub', [2, 3], 291],
]) {
  const specs = read(id)
  for (const i of indices) {
    reduce(specs[i], short + i, 1, budget)
    reduce(specs[i], short + i + '_far', 1, Math.ceil(budget * 0.28))
  }
}
const json = JSON.stringify(document)
const header = Buffer.from(json + ' '.repeat((4 - (Buffer.byteLength(json) % 4)) % 4))
const bin = Buffer.concat(parts)
const word = (...xs) => Buffer.from(new Uint32Array(xs).buffer)
fs.writeFileSync(
  'public/rama/park/grove.glb',
  Buffer.concat([
    word(0x46546c67, 2, 28 + header.length + bin.length, header.length, 0x4e4f534a),
    header,
    word(bin.length, 0x004e4942),
    bin,
  ]),
)
