import { build } from 'vite'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const outDir = 'sites/cradle/dist'
await build({ mode: 'sites', build: { outDir } })
const types = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.wav': 'audio/wav',
  '.glb': 'model/gltf-binary',
}
const files = []
for (const item of (await readdir(outDir, { recursive: true })).sort()) {
  const name = item.replaceAll('\\', '/')
  const mime = types[extname(name)]
  if (!mime) continue
  const data = await readFile(join(outDir, item))
  const group =
    name.startsWith('opening/') || name === 'characters/maintenance-eva.glb' ? 'opening' : 'preview'
  // The walking rig stays lazy. The workshop only needs the eight thumbnails.
  if (group === 'preview' && !name.startsWith('previews/')) continue
  files.push({
    path: '/' + name,
    group,
    bytes: data.byteLength,
    mime,
    revision: createHash('sha256').update(data).digest('hex').slice(0, 12),
  })
}
assert.ok(files.some((f) => f.path === '/characters/maintenance-eva.glb'))
assert.ok(files.some((f) => f.path === '/opening/zhu.wav'))
// Story and park assets stay lazy. Verify their presence without downloading
// the room, character rig and garden during the prologue's progress screen.
for (const file of [
  'rama/park/grove.glb',
  'rama/park.rgi',
  'rama/hall.rgi',
  'characters/mannequin.glb',
]) {
  const original = await readFile(join('public', file))
  assert.ok(original.length && original.equals(await readFile(join(outDir, file))), file)
}
const index = join(outDir, 'index.html')
const html = (await readFile(index, 'utf8'))
  .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-cradle="site">')
  .replace('星际谜案 · 模型工坊', '星际谜案 · 摇篮')
  .replace('href="/opening"', 'href="#/opening"')
  .replace(
    '</head>',
    () =>
      '<script type="application/json" id="cradleFiles">' +
      JSON.stringify(files).replaceAll('<', '\\u003c') +
      '</script>\n</head>',
  )
assert.match(html, /data-cradle="site"/)
await writeFile(index, html)
const notice = await Promise.all(
  [
    'node_modules/three/LICENSE',
    'node_modules/mediabunny/LICENSE',
    'public/rama/CREDITS.md',
    'public/characters/CREDITS.txt',
    'public/characters/maintenance-eva-LICENSE.txt',
    'public/opening/CREDITS.md',
  ].map((f) => readFile(f, 'utf8')),
)
await writeFile(join(outDir, 'NOTICE.txt'), notice.join('\n\n'))
console.log('Verified hosted asset sizes:', files.length, 'resources')
