// Import the default asset previews exported by the dev-only bake page.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const files = JSON.parse(await readFile(process.argv[2], 'utf8'))
const dir = new URL('../public/previews/', import.meta.url)
await mkdir(dir, { recursive: true })
for (const key of [
  'station',
  'ring',
  'hub',
  'dock',
  'solar',
  'gallery',
  'shuttle',
  'antenna',
]) {
  const url = files[key],
    prefix = 'data:image/png;base64,'
  if (!url?.startsWith(prefix)) throw Error('Missing preview ' + key)
  const bytes = Buffer.from(url.slice(prefix.length), 'base64')
  if (
    bytes.readUInt32BE(0) !== 0x89504e47 ||
    bytes.readUInt32BE(16) !== 128 ||
    bytes.readUInt32BE(20) !== 94
  )
    throw Error('Invalid preview ' + key)
  await writeFile(new URL(key + '.png', dir), bytes)
}
