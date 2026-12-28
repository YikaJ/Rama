// Mount a single owner of the camera, renderer and input handlers.
async function start() {
  if (['/opening', '/preview/opening'].includes(location.pathname.replace(/\/$/, ''))) {
    document.body.replaceChildren()
    await import('./opening/index')
  } else {
    await import('./main')
  }
}
start()
  .catch((error) => {
    console.error(error)
    document.body.textContent = '场景加载失败，请重新载入。'
    document.body.style.color = 'white'
  })
  .finally(() => {
    document.body.style.visibility = ''
    document.body.style.background = ''
  })
export {}
