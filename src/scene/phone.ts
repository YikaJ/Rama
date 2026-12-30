// Decide before loading any scene. A narrow window, high DPR or a touchscreen
// alone doesn't identify a phone. iPadOS can advertise desktop Safari.
export function handheld(ua: string, touches = 0, mobile = false) {
  return (
    mobile ||
    /iPhone|iPod|iPad|Android|HarmonyOS|Windows Phone|webOS|BlackBerry|Opera Mini|IEMobile|Mobile\//i.test(
      ua,
    ) ||
    (/Macintosh/i.test(ua) && touches > 1)
  )
}

let touch = false
export const touchGame = () => touch

export function desktopOnly() {
  const ua = navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  const simulate = (query: string) => new URLSearchParams(query).get('touch') === '1'
  if (
    handheld(ua.userAgent, ua.maxTouchPoints, ua.userAgentData?.mobile) ||
    simulate(location.search) ||
    simulate(location.hash.split('?')[1])
  )
    return true

  // Keep the existing input pad for touch-only PCs. Hybrid laptops keep
  // normal desktop controls and quality, even in a narrow split window.
  touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches
  if (touch) document.documentElement.classList.add('handheld')
  return false
}

export function desktopLink(href: string) {
  const url = new URL(href)
  if (url.searchParams.has('touch')) url.searchParams.delete('touch')
  if (url.hash.startsWith('#/')) {
    const route = new URL(url.hash.slice(1), url)
    if (route.searchParams.has('touch')) {
      route.searchParams.delete('touch')
      url.hash = route.pathname + route.search
    }
  }
  return url.href
}

export async function enterFullscreen() {
  if (!document.fullscreenElement && document.fullscreenEnabled) {
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    } catch {
      /* Embedded browsers may disallow full-screen. */
    }
  }
}

export function stickDirection(x: number, y: number, radius: number) {
  const length = Math.hypot(x, y)
  if (length < radius * 0.135 || !radius) return { x: 0, z: 0, fast: false }
  return { x: x / length, z: -y / length, fast: length >= 0.782 * radius }
}

export function movementPad(canvas: HTMLCanvasElement, onAction: () => void, wake: () => void) {
  const box = document.createElement('div')
  box.className = 'touchMotion'
  box.hidden = true
  box.innerHTML = `<div class="stick" aria-label="移动摇杆，推到底加速"><span class="dash"></span><i></i></div>
 <button type="button" aria-label="互动">互动</button>`
  const parent = canvas.closest('main') ?? document.body
  parent.append(box)
  const stick = box.querySelector<HTMLElement>('.stick')!
  const thumb = stick.querySelector('i')!
  const action = box.querySelector('button')!
  // In the park each contextual prompt already is the action button.
  action.hidden = canvas.id === 'filmback'
  action.onclick = () => {
    action.blur()
    if (!box.hidden) onAction()
  }
  let pointer: number | undefined,
    x0 = 0,
    y0 = 0,
    radius = 0
  let state = stickDirection(0, 0, 1)
  function reset() {
    pointer = undefined
    state = stickDirection(0, 0, 1)
    thumb.style.transform = ''
    stick.classList.remove('run', 'held')
  }
  function drag(e: PointerEvent) {
    if (e.pointerId !== pointer) return
    const x = e.clientX - x0,
      y = e.clientY - y0
    state = stickDirection(x, y, radius)
    const gain = Math.min(1, radius / Math.max(0.01, Math.hypot(x, y)))
    thumb.style.transform = 'translate3d(' + x * gain + 'px,' + y * gain + 'px,0)'
    stick.classList.toggle('run', state.fast)
  }
  stick.onpointerdown = (e) => {
    if (box.hidden || pointer !== undefined || e.button !== 0) return
    e.preventDefault()
    const rect = stick.getBoundingClientRect()
    pointer = e.pointerId
    x0 = rect.left + rect.width / 2
    y0 = rect.top + rect.height / 2
    radius = rect.width * 0.385
    stick.setPointerCapture(pointer)
    stick.classList.add('held')
    wake()
    drag(e)
  }
  stick.onpointermove = drag
  stick.onpointerup =
    stick.onpointercancel =
    stick.onlostpointercapture =
      (e) => {
        if (pointer === e.pointerId) reset()
      }
  return {
    get state() {
      return state
    },
    reset,
    show(on: boolean) {
      box.hidden = !on
      if (!on) reset()
    },
  }
}
