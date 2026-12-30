import { desktopOnly } from './scene/phone'
import './scene/phone.css'
import { sceneOwner, shared, watchSharedRoutes } from './scene/paths'
import { launch, prepareGame } from './scene/launch'

// Mount a single owner of the camera, renderer and input handlers.
async function start() {
  if (desktopOnly()) {
    document.querySelector('main')?.remove()
    launch.desktop()
    return
  }
  const scene = sceneOwner()
  if (shared) watchSharedRoutes(scene)
  if (scene !== '/preview') document.querySelector('main')?.remove()
  if (scene === '/opening') {
    document.querySelector('#launch .name')!.textContent='摇篮'
    document.querySelector('#launch .latin')!.textContent='CRADLE'
  }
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
