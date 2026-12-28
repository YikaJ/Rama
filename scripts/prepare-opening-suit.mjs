// Offline only. Usage: node scripts/prepare-opening-suit.mjs /path/to/original.glb
// Keeps all source UVs, joints and PBR images. The second index stream can
// be ignored by standard glTF viewers. Animation is authored in the scene.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { MeshoptSimplifier as simplify } from 'meshoptimizer'

const input = fs.readFileSync(process.argv[2])
assert.equal(input.readUInt32LE(0), 0x46546c67)
const headerLength = input.readUInt32LE(12)
const gltf = JSON.parse(input.subarray(20, 20 + headerLength).toString())
const data = input.subarray(28 + headerLength)
const view = (i) => {
  const v = gltf.bufferViews[i]
  return data.subarray(v.byteOffset, v.byteOffset + v.byteLength)
}
const { accessors, bufferViews } = gltf
assert.equal(accessors[0].count, 175001, 'Expected the unmodified Grab3D suit')
assert.equal(bufferViews[3].byteStride, 52)
assert.equal(gltf.skins[0].inverseBindMatrices, 6)
const v = view(3),
  i = view(4)
const vertices = new Float32Array(v.buffer, v.byteOffset, v.byteLength / 4)
const indices = new Uint32Array(i.buffer, i.byteOffset, i.byteLength / 4)
await simplify.ready
const [close, nearError] = simplify.simplify(indices, vertices, 13, 78000 * 3, 0.001, ['ErrorAbsolute'])
const [wide, farError] = simplify.simplify(close, vertices, 13, 22600 * 3, 0.004, ['ErrorAbsolute'])
const [remap, count] = simplify.compactMesh(close)
const width = count < 65535 ? 2 : 4
const ArrayType = width === 2 ? Uint16Array : Uint32Array
const vertexBuffer = Buffer.alloc(count * 52)
for (let original = 0; original < remap.length; original++) {
  if (remap[original] >= count) continue
  v.copy(vertexBuffer, remap[original] * 52, original * 52, original * 52 + 52)
}
for (let j = 0; j < wide.length; j++) {
  const mapped = remap[wide[j]]
  assert.ok(mapped < count)
  wide[j] = mapped
}
const blocks = [
  view(0),
  view(1),
  view(2),
  vertexBuffer,
  Buffer.from(new ArrayType(close).buffer),
  view(5),
  Buffer.from(new ArrayType(wide).buffer),
]
const pad = (n) => (n + 3) & ~3
const packed = Buffer.alloc(blocks.reduce((sum, b) => sum + pad(b.length), 0))
let offset = 0
gltf.bufferViews = blocks.map((b, i) => {
  const item = {
    ...(i === 6 ? bufferViews[4] : bufferViews[i]),
    byteOffset: offset,
    byteLength: b.length,
  }
  b.copy(packed, offset)
  offset += pad(b.length)
  return item
})
gltf.buffers = [{ byteLength: packed.length }]
delete gltf.animations
gltf.accessors = accessors.slice(0, 7)
for (let j = 0; j < 5; j++) accessors[j].count = count
const f = new Float32Array(vertexBuffer.buffer, vertexBuffer.byteOffset, vertexBuffer.length / 4)
for (let axis = 0; axis < 3; axis++) {
  let lo = Infinity,
    hi = -Infinity
  for (let j = axis; j < f.length; j += 13) {
    lo = Math.min(lo, f[j])
    hi = Math.max(hi, f[j])
  }
  accessors[0].min[axis] = lo
  accessors[0].max[axis] = hi
}
accessors[5].count = close.length
accessors[5].componentType = width === 2 ? 5123 : 5125
gltf.accessors.push({ ...accessors[5], bufferView: 6, count: wide.length })
gltf.asset.extras = { ...gltf.asset.extras, wideIndices: 7 }
const json = Buffer.from(JSON.stringify(gltf))
const output = Buffer.alloc(28 + pad(json.length) + packed.length, 0x20)
output.write('glTF')
output.writeUInt32LE(2, 4)
output.writeUInt32LE(output.length, 8)
output.writeUInt32LE(pad(json.length), 12)
output.write('JSON', 16)
json.copy(output, 20)
output.writeUInt32LE(packed.length, 20 + pad(json.length))
output.write('BIN\0', 24 + pad(json.length))
packed.copy(output, 28 + pad(json.length))
fs.writeFileSync('public/characters/maintenance-eva.glb', output)
console.log({
  count,
  near: close.length / 3,
  nearError,
  far: wide.length / 3,
  farError,
  bytes: output.length,
})
