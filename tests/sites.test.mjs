import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const file = (path, group = 'opening') => ({
  path,
  group,
  revision: 'r1',
  bytes: 3,
  mime: 'application/octet-stream',
})

async function boot(t, files, fetch) {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  const percentages = []
  const nodes = {}
  const getElementById = (id) =>
    (nodes[id] ??= {
      classList: new Set(),
      firstElementChild: { style: {} },
      setAttribute(key, value) {
        if (key === 'aria-valuenow') percentages.push(Number(value))
      },
    })
  getElementById('cradleFiles').textContent = JSON.stringify(files)
  const env = {
    document: {
      documentElement: { dataset: { cradle: 'site' } },
      hidden: true,
      getElementById,
      body: { classList: { remove() {} } },
    },
    window: globalThis,
    location: new URL('https://example.invalid/'),
    WebGL2RenderingContext: class {},
    requestAnimationFrame() {},
    fetch,
  }
  const old = Object.keys(env).map((key) => [key, globalThis[key]])
  t.after(async () => {
    for (const [key, value] of old) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    await server.close()
  })
  Object.assign(globalThis, env)
  const paths = await server.ssrLoadModule('/src/scene/paths.ts')
  const { launch, prepareGame } = await server.ssrLoadModule(
    '/src/scene/launch.ts',
  )
  return { nodes, percentages, paths, launch, prepareGame }
}

test('Sites loads only the chosen scene, retries a truncated response and waits for the first frame', async (t) => {
  const requests = []
  const { nodes, percentages, paths, launch, prepareGame } = await boot(
    t,
    [file('/actor.glb'), file('/thumb.jpg', 'preview')],
    async (url) => {
      requests.push(url)
      return new Response(requests.length === 1 ? 'a' : 'abc')
    },
  )
  assert.equal(paths.pageURL().pathname, '/opening')
  location.hash = paths.linkTo('/preview/shuttle?view=walk')
  assert.equal(paths.pageURL().pathname, '/preview/shuttle')
  assert.equal(paths.pageURL().searchParams.get('view'), 'walk')
  await prepareGame(true)
  assert.deepEqual(requests, ['/actor.glb?v=r1', '/actor.glb?v=r1'])
  const url = paths.asset('/actor.glb')
  assert.match(url, /^blob:/)
  URL.revokeObjectURL(url)
  assert.equal(paths.asset('/thumb.jpg'), '/thumb.jpg')
  assert.equal(nodes.launchValue.textContent, '80%')
  launch.finish()
  assert.equal(nodes.launchValue.textContent, '100%')
  assert.deepEqual(
    percentages,
    [...percentages].sort((a, b) => a - b),
  )
})

test('Sites stops after one retry and offers recovery instead of leaving a stalled progress bar', async (t) => {
  const requests = []
  const { nodes, launch, prepareGame } = await boot(
    t,
    [file('/actor.glb'), file('/thumb.jpg', 'preview')],
    async (url) => {
      requests.push(url)
      return new Response('', { status: 404 })
    },
  )
  const log = t.mock.method(console, 'error', () => {})
  await prepareGame(false).catch(launch.fail)
  assert.deepEqual(requests, ['/thumb.jpg?v=r1', '/thumb.jpg?v=r1'])
  assert.match(String(log.mock.calls[0].arguments[0]), /HTTP 404/)
  assert.equal(nodes.launchStatus.textContent, '加载中断')
  assert.equal(nodes.launchBar.hidden, true)
  assert.equal(nodes.launchActions.hidden, false)
  assert.equal(nodes.launchCopy.hidden, false)
  assert.equal(typeof nodes.launchRetry.onclick, 'function')
})
