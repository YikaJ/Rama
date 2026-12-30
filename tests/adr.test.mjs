import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (path) => readFileSync(resolve(root, path), 'utf8')
const adr = 'docs/adr'

test('each ADR has one ID and one index entry, with early experiments listed separately', () => {
  const files = readdirSync(join(root, adr)).filter(
    (name) => name.endsWith('.md') && name !== 'README.md',
  )
  const entries = new Map()
  let group = '已采纳'
  for (const line of read(adr + '/README.md').split(/\r?\n/)) {
    if (/^#{2,3} /.test(line)) group = line.match(/^### (前期探索|已替代)/)?.[1] ?? '已采纳'
    const row = line.match(/^\|[^|]+\|\s*\[(\d{4}) [^\]]+\]\(([^)]+)\)/)
    if (!row) continue
    const [, id, file] = row
    assert.ok(!entries.has(id), 'Duplicate index entry for ADR-' + id)
    entries.set(id, { file, group })
  }
  assert.deepEqual([...entries.values()].map((entry) => entry.file).sort(), files.sort())
  for (const file of files) {
    const id = file.match(/^(\d{4})-/)?.[1]
    const [heading, , status] = read(join(adr, file)).split(/\r?\n/)
    assert.ok(id && heading.startsWith('# ADR-' + id + ' · '), file)
    assert.match(status, /^(已采纳|前期探索|已替代) · .+ · .+/, file)
    assert.deepEqual(entries.get(id), { file, group: status.split(' · ')[0] }, file)
  }
})

test('project guidance, ADRs and evidence link to existing files and sections', () => {
  const docs = readdirSync(join(root, 'docs'), { recursive: true })
    .filter((path) => path.endsWith('.md'))
    .map((path) => join('docs', path))
  const missing = []
  for (const file of ['AGENTS.md', 'CONTEXT.md', 'README.md', ...docs]) {
    const text = read(file).replace(/^```[\s\S]*?^```/gm, '')
    for (const [, href] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(href)) continue
      const [path, fragment] = href.split('#')
      const target = path ? resolve(root, dirname(file), decodeURIComponent(path)) : resolve(root, file)
      if (!existsSync(target)) missing.push(file + ' → ' + href)
      else if (fragment && target.endsWith('.md')) {
        const headings = [...read(target).matchAll(/^#{1,6} (.+)$/gm)]
        const slug = (title) =>
          title
            .toLowerCase()
            .replace(/[^\p{L}\p{N}_ -]/gu, '')
            .replaceAll(' ', '-')
        if (!headings.some(([, title]) => slug(title) === decodeURIComponent(fragment)))
          missing.push(file + ' → ' + href)
      }
    }
  }
  assert.deepEqual(missing, [])
})
