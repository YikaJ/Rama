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
      classList: new (class extends Set {
        remove(key) {
          return this.delete(key)
        }
        contains(key) {
          return this.has(key)
        }
      })(),
      isConnected: true,
      remove() {
        this.isConnected = false
      },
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
      body: {
        classList: { remove() {} },
        append(node) {
          node.isConnected = true
        },
      },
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
  assert.equal(paths.sceneOwner(), '/rama')
  assert.equal(paths.pageURL().searchParams.get('start'),'park')
  location.hash = paths.linkTo('/opening')
  assert.equal(paths.sceneOwner(), '/opening')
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

test('a late scene failure restores the loader with usable retry controls', async (t) => {
  const { launch, nodes } = await boot(t, [], async () => new Response('ok'))
  t.mock.method(console, 'error', () => {})
  launch.finish()
  nodes.launch.classList.add('ending')
  nodes.launch.remove()
  launch.fail(new Error('Could not load grove'))
  assert.equal(nodes.launch.isConnected, true)
  assert.equal(nodes.launch.classList.has('ending'), false)
  assert.equal(nodes.launch.classList.has('failed'), true)
  assert.equal(nodes.launchActions.hidden, false)
  assert.equal(typeof nodes.launchRetry.onclick, 'function')
})

test('the share link switches between story and editor once, and keeps workshop navigation local', async (t) => {
  const { paths } = await boot(t, [], async () => new Response('ok'))
  for (const [from, to, count] of [
    ['/story?review=briefing', '/story', 1],
    ['/story', '/story?review=dawn', 1],
    ['/story?review=briefing', '/story?chapter=5', 1],
    ['/rama?view=walk&start=park', '/rama?view=park', 1],
    ['/preview/station', '/preview/shuttle?view=walk', 0],
    ['/preview/shuttle?view=walk', '/opening', 1],
  ]) {
    globalThis.window = new EventTarget()
    location.hash = paths.linkTo(from)
    let reloads = 0
    location.reload = () => reloads++
    paths.watchSharedRoutes(paths.sceneOwner())
    location.hash = paths.linkTo(to)
    window.dispatchEvent(new Event('popstate'))
    window.dispatchEvent(new Event('hashchange'))
    assert.equal(reloads, count, from + ' to ' + to)
  }
})
