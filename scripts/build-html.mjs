import { build } from 'esbuild'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const recorder = process.argv.includes('--recorder')
const output = recorder ? 'release/Rama-Recorder.html' : 'release/Cradle.html'
const read = (path) => readFile(path, 'utf8')
const mimes = {
  '.rgi': 'application/octet-stream',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
}
const files = (await readdir('public', { recursive: true }))
  .sort()
  .filter((name) => mimes[extname(name)] && name.replaceAll('\\', '/') !== 'art/cradle.webp')
const assets = []
for (const name of files) {
  const source = await readFile(join('public', name))
  const id = '/' + name.replaceAll('\\', '/')
  assets.push(
    '<script type="application/octet-stream" id="' +
      id +
      '" data-mime="' +
      mimes[extname(name)] +
      '">' +
      source.toString('base64') +
      '</script>',
  )
}

// Register the style only when its owner is imported. The workshop and
// the opening both use global controls, with intentionally different CSS.
const styles = {
  name: 'inline-styles',
  setup(bundle) {
    bundle.onLoad({ filter: /\.css$/ }, async ({ path }) => {
      const result = await build({
        entryPoints: [path],
        bundle: true,
        write: false,
        minify: true,
      })
      assert.equal(result.outputFiles.length, 1)
      return {
        loader: 'js',
        contents:
          'const style=document.createElement("style");style.textContent=' +
          JSON.stringify(result.outputFiles[0].text) +
          ';document.head.append(style);',
      }
    })
  },
}
const bundle = await build({
  entryPoints: ['src/entry.ts'],
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  minify: true,
  charset: 'utf8',
  legalComments: 'inline',
  define: {
    'import.meta.env.DEV': 'false',
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [styles],
  metafile: true,
})
assert.equal(bundle.outputFiles.length, 1)
assert.equal(Object.values(bundle.metafile.outputs)[0].imports.length, 0)
const js = bundle.outputFiles[0].text
assert.ok(!/<\/script\s*>/i.test(js))
const notices = await Promise.all(
  [
    'node_modules/three/LICENSE',
    'node_modules/mediabunny/LICENSE',
    'public/characters/CREDITS.txt',
    'public/characters/maintenance-eva-LICENSE.txt',
    'public/opening/CREDITS.md',
    'public/rama/CREDITS.md',
  ].map(read),
)
const loader = String.raw`
const __GM_ASSET__=(()=>{
  const urls=new Map();
  return path=>{
    if(urls.has(path))return urls.get(path);
    const entry=document.getElementById(path);
    if(!entry||!entry.dataset.mime)throw new Error('缺少内嵌资源 '+path);
    const text=entry.textContent;
    let bytes;
    if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(text);
    else{
      const raw=atob(text);
      bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    }
    const href=URL.createObjectURL(new Blob([bytes],{type:entry.dataset.mime}));
    urls.set(path,href);
    entry.remove();
    return href;
  }
})();
`
const html = (await read('index.html'))
  .replace('星际谜案 · 模型工坊', '星际谜案 · 摇篮')
  .replace('href="/opening"', 'href="#/opening"')
  .replace(
    'src="/art/cradle.webp"',
    'src="data:image/webp;base64,' + (await readFile('public/art/cradle.webp')).toString('base64') + '"',
  )
  // Paint the poster before the browser parses the embedded asset blocks.
  .replace(
    '<script type="module" src="/src/entry.ts"></script>',
    () =>
      '<script type="text/plain" id="credits">' +
      notices.join('\n\n') +
      '</script>\n' +
      assets.join('\n') +
      '\n<script>\n' +
      loader +
      (recorder
        ? "if(!location.hash) history.replaceState({}, '', '#/rama?view=walk&start=park');"
        : '') +
      '\n' +
      js +
      '\n</script>',
  )

// Check what is actually in the finished document, not only the inputs.
const embedded = [
  ...html.matchAll(
    /<script type="application\/octet-stream" id="([^"]+)" data-mime="[^"]+">([^<]+)<\/script>/g,
  ),
]
assert.equal(embedded.length, files.length)
for (const [, url, data] of embedded)
  assert.ok(Buffer.from(data, 'base64').equals(await readFile('public' + url)), url)
assert.doesNotMatch(html, /<script\s+[^>]*\bsrc=|<link\s+[^>]*rel="(?:stylesheet|modulepreload)"/i)
await mkdir('release', { recursive: true })
await writeFile(output, html)
console.log(output, Buffer.byteLength(html), 'bytes,', files.length, 'assets byte-verified')
