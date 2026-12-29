import { pageURL } from './paths.ts'

export const orientationEvent = 'gm-orientation'
let phone = false
let covered = false
export const touchGame = () => phone
export const needsTurn = () => covered

export function handheld(
  width: number,
  height: number,
  coarse: boolean,
  touches: number,
  ua: string,
) {
  return (
    /iPhone|iPod|Android.+Mobile|Windows Phone/i.test(ua) ||
    ((coarse || touches > 0) && Math.min(width, height) <= 820)
  )
}

type Lockable = ScreenOrientation & { lock?: (mode: 'landscape') => Promise<void> }

// The orientation API is optional and may require a user gesture plus
// full-screen. The physical viewport remains authoritative in either case.
export async function enterLandscape() {
  const o = window.screen?.orientation as Lockable | undefined
  if (!document.fullscreenElement && document.fullscreenEnabled) {
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    } catch {
      /* Embedded browsers may disallow full-screen. */
    }
  }
  if (phone && o?.lock) {
    try {
      await o.lock('landscape')
    } catch {
      /* Rotate by hand. */
    }
  }
}

export function waitForLandscape() {
  // Shared links keep device simulation outside the hash while navigating.
  const forced =
    pageURL().searchParams.get('touch') ??
    new URLSearchParams(location.search).get('touch')
  phone =
    forced === '1' ||
    handheld(
      innerWidth,
      innerHeight,
      matchMedia('(pointer: coarse)').matches,
      navigator.maxTouchPoints,
      navigator.userAgent,
    )
  if (!phone) return Promise.resolve()
  document.documentElement.classList.add('handheld')
  const turn = document.createElement('dialog')
  turn.id = 'rotatePhone'
  turn.setAttribute('aria-labelledby', 'rotateTitle')
  turn.innerHTML = `<div class="turnStage">
   <span>星际谜案</span>
   <svg viewBox="0 0 116 98" aria-hidden="true" fill="none" stroke="currentColor">
    <g class="turnIcon" stroke-width="2.4"><rect x="37" y="12" width="42" height="74" rx="7"/><path d="M52 18h12M52 80h12" stroke-linecap="round"/></g>
    <g stroke="#d1ad7d" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M12 43Q14 17 26 12l-1 10M26 12l-10-1M104 55Q102 81 90 86l1-10M90 86l10 1"/></g>
   </svg>
   <h1 id="rotateTitle">请将手机横过来</h1>
   <p>若画面没有旋转，请先关闭竖屏锁定。</p>
   <button type="button">全屏横向游玩</button>
 </div>`
  document.body.append(turn)
  const request = turn.querySelector('button')!
  request.hidden =
    !(window.screen?.orientation as Lockable | undefined)?.lock &&
    !document.fullscreenEnabled
  request.onclick = async () => {
    await enterLandscape()
    if (covered)
      turn.querySelector('p')!.textContent = '请关闭系统旋转锁定，把手机转到横向。'
  }
  turn.addEventListener('cancel', (e) => e.preventDefault())
  return new Promise<void>((ready) => {
    let started = false
    const sync = () => {
      const portrait = innerWidth <= innerHeight
      if (covered !== portrait) {
        covered = portrait
        if (portrait) {
          if (turn.showModal) turn.showModal()
          else turn.setAttribute('open', '')
        } else {
          if (turn.close) turn.close()
          else turn.removeAttribute('open')
        }
        window.dispatchEvent(new Event(orientationEvent))
      }
      if (!portrait && !started) {
        started = true
        ready()
      }
    }
    window.addEventListener('resize', sync)
    window.screen?.orientation?.addEventListener?.('change', sync)
    window.addEventListener('pageshow', sync)
    sync()
  })
}

export function stickDirection(x: number, y: number, radius: number) {
  const length = Math.hypot(x, y)
  if (length < radius * 0.135 || !radius) return { x: 0, z: 0, fast: false }
  return { x: x / length, z: -y / length, fast: length >= 0.782 * radius }
}

export function movementPad(
  canvas: HTMLCanvasElement,
  onAction: () => void,
  wake: () => void,
) {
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
    if (!covered && !box.hidden) onAction()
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
    if (covered || box.hidden || pointer !== undefined || e.button !== 0) return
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
