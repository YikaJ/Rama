// The standalone build supplies a private, lazy URL resolver. The normal
// Vite site continues to use its public files and history paths unchanged.
declare const __GM_ASSET__: (path: string) => string
export const portable = typeof __GM_ASSET__ === 'function'
export const hosted =
  typeof document !== 'undefined' &&
  document.documentElement?.dataset?.cradle === 'site'
export const shared = portable || hosted
const prepared = new Map<string, string>()

export function rememberAsset(path: string, data: Blob) {
  if (!prepared.has(path)) prepared.set(path, URL.createObjectURL(data))
}

export function asset(path: string) {
  return portable ? __GM_ASSET__(path) : (prepared.get(path) ?? path)
}

export function pageURL(path?: string) {
  const route = location.hash.slice(1)
  // Resolve the landing page once, before loading any scene-specific code.
  // File shares keep their filename and hosted links keep their query string.
  const current = shared
    ? route.startsWith('/')
      ? route
      : '/' + location.search
    : location.href
  const url = new URL(path ?? current, portable ? 'file:///' : location.href)
  if (url.pathname === '/' || url.pathname === '/index.html') {
    url.pathname = '/rama'
    url.searchParams.set('view', 'walk')
    if (!url.searchParams.has('start')) url.searchParams.set('start', 'park')
  }
  return url
}

export function linkTo(route: string) {
  return shared ? '#' + route : route
}

export function sceneOwner() {
  const path = pageURL().pathname.replace(/\/$/, '')
  if (path === '/rama' || path === '/story') return path
  return ['/opening', '/preview/opening'].includes(path)
    ? '/opening'
    : '/preview'
}

// Only the workshop owns in-place history navigation. Other screens use
// replaceState for local edits. A user following a link, even from the
// story editor to its player, must mount the target scene exactly once.
export function watchSharedRoutes(scene: ReturnType<typeof sceneOwner>) {
  let leaving = false
  const switchScene = (event: Event) => {
    if (scene === '/preview' && sceneOwner() === '/preview') return
    event.stopImmediatePropagation()
    if (leaving) return
    leaving = true
    location.reload()
  }
  window.addEventListener('popstate', switchScene, true)
  window.addEventListener('hashchange', switchScene, true)
}

export function replacePage(route: string, state: unknown = {}) {
  history.replaceState(state, '', linkTo(route))
}

export function pushPage(route: string, state: unknown = {}) {
  history.pushState(state, '', linkTo(route))
}
