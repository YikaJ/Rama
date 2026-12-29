import { pageURL } from '../scene/paths'
import { daylightClock, moments, timeLabel } from './daylight'
import './sunControl.css'

// Time is shared by explorable views in one tab. The narrative never
// samples these controls. Query parameters also allow a repeatable still.
export function sunControl(parent: HTMLElement) {
  const params = pageURL().searchParams
  const requested = params.get('hour')
  const slot = 'rama-sun'
  const clock = daylightClock()
  let persist = true
  if (requested !== null && requested.trim() && Number.isFinite(Number(requested))) {
    clock.set(Number(requested), params.get('cycle') === '1' ? 60 : 0)
    persist = false
  } else {
    try {
      const data = JSON.parse(sessionStorage.getItem(slot) ?? 'null')
      if (data && Number.isFinite(data.hour) && [0, 60, 720].includes(data.speed)) {
        clock.set(data.hour, data.speed)
      }
    } catch {
      /* A portable file can have no storage origin. */
    }
  }
  function keep() {
    if (!persist) return
    try {
      sessionStorage.setItem(slot, JSON.stringify({ hour: clock.hour, speed: clock.speed }))
    } catch {}
  }
  window.addEventListener('pagehide', keep)
  const trigger = document.createElement('button')
  trigger.className = 'sunTime'
  trigger.setAttribute('aria-keyshortcuts', 'Y')
  trigger.setAttribute('aria-expanded', 'false')
  trigger.setAttribute('aria-controls', 'sunMenu')
  trigger.title = '调节日照时刻 · Y'
  trigger.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" aria-hidden="true"><path d="M2 17h20M6 21h12M5 17a7 7 0 0 1 14 0M12 2v4M2.2 7l2.6 2.6M21.8 7l-2.6 2.6"/></svg>日照 <time></time>`
  const label = trigger.querySelector('time')!
  const menu = document.createElement('section')
  menu.id = 'sunMenu'
  menu.hidden = true
  menu.setAttribute('aria-label', '生活筒日照')
  menu.innerHTML = `<header><strong>舰内时刻</strong><output></output><button aria-label="收起日照">×</button></header>
    <input type="range" min="0" max="1439" step="1" aria-label="调整舰内时刻">
    <div class="sunPresets">${moments.map(([name, h]) => '<button data-h="' + h + '">' + name + '</button>').join('')}</div>
    <div class="sunModes"><button data-rate="0">固定</button><button data-rate="60">随航行</button><button data-rate="720">两分钟一昼夜</button></div>`
  const output = menu.querySelector('output')!,
    range = menu.querySelector('input')!
  parent.prepend(trigger)
  parent.parentElement!.append(menu)
  const presets = menu.querySelectorAll<HTMLButtonElement>('[data-h]')
  const modes = menu.querySelectorAll<HTMLButtonElement>('[data-rate]')
  function refresh() {
    const s = timeLabel(clock.hour)
    if (label.textContent !== s) label.textContent = output.textContent = s
    if (menu.hidden) return
    const v = String(Math.floor(clock.hour * 60 + 0.00001))
    if (range.value !== v) range.value = v
    range.setAttribute('aria-valuetext', s)
    for (const b of presets)
      b.setAttribute('aria-pressed', String(Math.abs(clock.hour - Number(b.dataset.h)) < 1 / 120))
    for (const b of modes) b.setAttribute('aria-pressed', String(clock.speed === Number(b.dataset.rate)))
  }
  function toggle(open: boolean) {
    menu.hidden = !open
    trigger.setAttribute('aria-expanded', String(open))
    refresh()
  }
  function choose(h: number, speed = 0) {
    clock.set(h, speed)
    persist = true
    refresh()
    keep()
  }
  trigger.onclick = () => toggle(menu.hidden)
  menu.querySelector('header button')!.addEventListener('click', () => toggle(false))
  range.oninput = () => choose(Number(range.value) / 60)
  for (const b of presets) b.onclick = () => choose(Number(b.dataset.h))
  for (const b of modes) b.onclick = () => choose(clock.hour, Number(b.dataset.rate))
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (
        !menu.hidden &&
        e.target instanceof Node &&
        !menu.contains(e.target) &&
        !trigger.contains(e.target)
      )
        toggle(false)
    },
    true,
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.altKey || e.ctrlKey || document.querySelector('dialog[open]')) return
      if (e.code === 'KeyY' && !e.repeat) toggle(menu.hidden)
      else if (!menu.hidden && e.code === 'Escape') {
        e.stopImmediatePropagation()
        toggle(false)
      } else if (e.target === range && e.code.startsWith('Arrow')) e.stopImmediatePropagation()
      else if (e.code === 'KeyH') toggle(false)
    },
    true,
  )
  refresh()
  let last = label.textContent
  return {
    get light() {
      return clock.light
    },
    update(seconds: number) {
      const day = clock.advance(seconds)
      if (last !== timeLabel(clock.hour)) {
        refresh()
        last = label.textContent
      }
      return day
    },
  }
}
