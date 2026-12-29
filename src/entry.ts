import { waitForLandscape } from './scene/phone'
import './scene/phone.css'
import { pageURL, shared } from './scene/paths'
import { launch, prepareGame } from './scene/launch'

function owner() {
  const path = pageURL().pathname.replace(/\/$/, '')
  if (path === '/rama' || path === '/story') return path
  return ['/opening', '/preview/opening'].includes(path) ? '/opening' : '/preview'
}

// Mount a single owner of the camera, renderer and input handlers.
async function start() {
  await waitForLandscape()
  const scene = owner()
  if (shared) {
    const initial = pageURL().href
    const walking = pageURL().searchParams.get('view') === 'walk'
    // Workshop cameras and model changes stay within its popstate handler.
    const switchOwner = (event: Event) => {
      const changeCamera=scene==='/rama'&&walking!==(pageURL().searchParams.get('view')==='walk')
      if (owner() !== scene || changeCamera || (scene === '/opening' && pageURL().href !== initial)) {
        event.stopImmediatePropagation()
        location.reload()
      }
    }
    window.addEventListener('popstate', switchOwner, true)
    window.addEventListener('hashchange', switchOwner, true)
  }
  if (scene !== '/preview') document.querySelector('main')?.remove()
  if (scene === '/rama' || scene === '/story') {
    const city = scene === '/rama'
    const name = city ? '罗摩号' : '新千年游牧'
    const title = document.querySelector<HTMLElement>('#launch .name')!
    title.textContent = name
    if (!city) title.style.fontSize = 'clamp(1.7rem,12vw,4rem)'
    document.querySelector('#launch .latin')!.textContent = city ? 'RAMA' : 'NOMADS'
    launch.progress(4, '正在载入', name)
    if (city) await (await import('./rama/index')).startRama()
    else await (await import('./story/index')).playStory()
    launch.finish(name)
    return
  }
  await prepareGame(scene === '/opening')
  if (scene === '/opening') {
    const { sceneReady } = await import('./opening/index')
    await sceneReady
  } else await import('./main')
  launch.finish()
}
start().catch(launch.fail)
