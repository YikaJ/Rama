import test from 'node:test'
import assert from 'node:assert/strict'

test('standalone routes preserve the HTML filename and keep workshop state in the fragment', async (t) => {
  const current = new URL('file:///games/星际谜案 试玩.html')
  const original = current.href
  const record = (state, unused, fragment) => {
    assert.ok(fragment.startsWith('#/'))
    current.hash = fragment
    history.state = state
  }
  const history = { pushState: record, replaceState: record }
  Object.assign(globalThis, {
    __GM_ASSET__: (path) => 'embedded:' + path,
    location: current,
    history,
  })
  t.after(() => {
    delete globalThis.__GM_ASSET__
    delete globalThis.location
    delete globalThis.history
  })
  const { pageURL, asset, linkTo, replacePage, pushPage } = await import(
    '../src/scene/paths.ts?local'
  )
  assert.equal(pageURL().pathname, '/rama')
  assert.equal(pageURL().search, '?view=walk&start=park')
  assert.equal(
    asset('/characters/mannequin.glb'),
    'embedded:/characters/mannequin.glb',
  )
  current.hash = linkTo('/opening?review')
  assert.ok(pageURL().searchParams.has('review'))
  pushPage('/preview/shuttle?view=walk', { fromWorkshop: true })
  assert.equal(pageURL().pathname, '/preview/shuttle')
  assert.equal(pageURL().searchParams.get('view'), 'walk')
  replacePage('/preview/shuttle?view=walk&quality=high', history.state)
  assert.equal(history.state.fromWorkshop, true)
  assert.equal(pageURL().searchParams.get('quality'), 'high')
  assert.equal(current.href.split('#')[0], original)
})

test('web routes and asset URLs stay usable without the offline resolver', async (t) => {
  globalThis.location = new URL(
    'https://example.invalid/preview/station?view=walk',
  )
  t.after(() => {
    delete globalThis.location
  })
  const { pageURL, asset, linkTo } = await import('../src/scene/paths.ts?site')
  assert.equal(pageURL().href, location.href)
  assert.equal(pageURL('/preview/shuttle').pathname, '/preview/shuttle')
  assert.equal(asset('/opening/zhu.wav'), '/opening/zhu.wav')
  assert.equal(linkTo('/opening'), '/opening')
  location.href = 'https://example.invalid/?hour=18.3'
  assert.equal(pageURL().pathname, '/rama')
  assert.equal(pageURL().searchParams.get('hour'), '18.3')
  assert.equal(pageURL().searchParams.get('start'), 'park')
  assert.equal(pageURL('/opening').pathname, '/opening')
})
