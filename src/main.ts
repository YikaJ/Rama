import { asset, linkTo, pageURL, pushPage, replacePage } from './scene/paths.ts'
import { enterFullscreen, touchGame } from './scene/phone'
import { mountMonitor, showMonitor } from './monitor'
import { readQuality } from './quality'
import { doors } from './models/ferry/doors'
import { loadPlayer } from './ferryPlayer'
import './style.css'
import './boardingHud.css'
import { catalog, fields, defaults, terminalCount } from './models'
import { quay } from './models/structure'
import {
  setQuality,
  capture,
  prefetchFlightDeck,
  cancelFlightPrefetch,
  visibleDoor,
  displayAction,
  enterWalk,
  offset,
  build,
  setView,
  start,
  spin,
  wire,
  thumbnail,
  toggleShot,
} from './render'
import config from './station.json'

const el = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!
el<HTMLAnchorElement>('#opening').href = linkTo('/opening')
el<HTMLAnchorElement>('#rama').href = linkTo('/rama')
const icons: Record<string, string> = {
  tune: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  photo: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  rotate: 'M4 10c2-4 13-5 17 0 3 5-7 8-14 6M6 12l-3 4 4 3M12 3v18',
  mesh: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M12 2v10m-9 5 9-5 9 5',
  reset: 'M4 5v6h6M5 10a8 8 0 1 1 1 8',
  movie:
    'M9 6l10 6-10 6zM4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
}
function btn(id: string, label: string, words = false) {
  const icon = icons[id]
    ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="' +
      icons[id] +
      '"/></svg>'
    : ''
  return (
    '<button id="' +
    id +
    '" aria-label="' +
    label +
    '" title="' +
    label +
    '">' +
    icon +
    (!icon || words ? '<span>' + label + '</span>' : '') +
    '</button>'
  )
}
el('#actions').innerHTML =
  btn('enter', '进入廊桥') +
  btn('cockpit', '风挡') +
  btn('seats', '双座') +
  btn('instruments', '仪表') +
  btn('throttle', '推力台') +
  btn('plume', '喷流') +
  btn(doors.port.view, '左舷门') +
  btn(doors.starboard.view, '右舷门') +
  btn('engines', '尾推') +
  btn('below', '仰视') +
  btn('drive', '主推进器') +
  btn('orbit', '近轨视角') +
  btn('habitat', '居住带') +
  btn('transfer', '转接舱') +
  btn('harbor', '港区全景') +
  btn('approach', '入港视角') +
  btn('service', '机库作业') +
  btn('berth', '07 号泊位') +
  btn('movie', '外景运镜', true) +
  btn('tune', '调整参数', true) +
  btn('photo', '保存模型截图') +
  btn('expand', '切换全屏')
mountMonitor(setQuality)
if (touchGame() && !document.fullscreenEnabled) el('#expand').hidden = true
for (const key of ['cockpit', 'seats', 'instruments', 'throttle', 'enter']) {
  const button = el('#' + key)
  button.addEventListener('pointerenter', prefetchFlightDeck)
  button.addEventListener('focus', prefetchFlightDeck)
  button.addEventListener('pointerleave', cancelFlightPrefetch)
  button.addEventListener('blur', cancelFlightPrefetch)
}
const detailModes = [
  'cockpit',
  'seats',
  'instruments',
  'throttle',
  doors.port.view,
  doors.starboard.view,
  'engines',
  'plume',
]
const markingViews = ['portMark', 'starboardMark', 'livery']
const wheelModes = ['habitat', 'transfer']
const stationModes = [
  'orbit',
  ...wheelModes,
  'harbor',
  'approach',
  'below',
  'drive',
  'service',
  'apron',
]
const dockModes = ['berth']
const modes = ['perspective', 'front', 'side', 'top']
const cameraModes = [...modes, ...detailModes, ...stationModes, ...dockModes]
el('#toolbar').innerHTML =
  modes.map((v, i) => btn(v, ['透视', '正视', '侧视', '俯视'][i])).join('') +
  btn('apron', '双泊位') +
  '<i></i>' +
  btn('rotate', '自动旋转') +
  btn('mesh', '线框') +
  btn('reset', '复位视角')
const ids = Object.keys(catalog)
const params = { ...defaults }
type Key = keyof typeof params
const keys = Object.keys(fields) as Key[]
let current = '',
  rotating = false,
  lines = false,
  playing = false
const panel = el('aside')
const active = (id: string, state: boolean) =>
  el('#' + id).setAttribute('aria-pressed', String(state))
function setMode(mode: string) {
  for (const item of cameraModes) active(item, mode === item)
}
function rotate(on: boolean) {
  rotating = on
  spin(on)
  active('rotate', on)
}
function stopShot() {
  if (playing) toggleShot()
}
function view(v: string) {
  const u = pageURL()
  if (
    v !== 'perspective' &&
    (cameraModes.includes(v) || markingViews.includes(v))
  )
    u.searchParams.set('view', v)
  else u.searchParams.delete('view')
  replacePage(u.pathname + u.search)
  stopShot()
  rotate(false)
  setMode(v)
  const berth =
    current === 'shuttle' &&
    v === 'perspective' &&
    u.searchParams.get('state') === 'voyage'
  setView(berth ? 'berthOverview' : v)
}
function urlFor(key: string) {
  const u = pageURL('/preview/' + key)
  if (
    ['shuttle', 'station', 'ring'].includes(key) &&
    pageURL().searchParams.has('quality')
  )
    u.searchParams.set('quality', readQuality())
  for (const k of keys)
    if (params[k] !== defaults[k]) u.searchParams.set(k, String(params[k]))
  return u.pathname + u.search
}
function redraw(reset = false) {
  stopShot()
  const count = build(current, params, reset)
  const dimension: Record<string, string> = {
    station: `直径 10.0 km　·　${terminalCount} 座停泊港`,
    ring: `直径 10.0 km　·　${params.spokes} 条辐臂　·　${params.sectors} 段承压舱`,
    dock: `平台 184 × 158 m　·　GM-407 艇长 ${quay.ship} m`,
    shuttle: `艇长 ${quay.ship} m`,
  }
  el('#stats').textContent =
    current === 'station' || current === 'ring'
      ? dimension[current] + '　·　P 性能'
      : (dimension[current] ? dimension[current] + '　·　' : '') +
        Math.round(count).toLocaleString('en-US') +
        ' 三角面'
  for (const key of ids)
    el<HTMLAnchorElement>('#link-' + key).href = linkTo(urlFor(key))
}
document.addEventListener('modeldetail', (e) => {
  if (current === 'shuttle')
    el('#stats').textContent =
      `艇长 ${quay.ship} m　·　` +
      (e as CustomEvent<number>).detail.toLocaleString('en-US') +
      ' 三角面'
})
let pending = 0
function controls() {
  el('#fields').innerHTML = ''
  for (const k of catalog[current].keys) {
    const [title, min, max, step] = fields[k]
    const label = document.createElement('label')
    label.innerHTML =
      '<span>' +
      title +
      '<b>' +
      params[k] +
      '</b></span><input aria-label="' +
      title +
      '" type="range" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      params[k] +
      '">'
    const input = label.querySelector('input')!
    input.oninput = () => {
      params[k] = input.valueAsNumber
      label.querySelector('b')!.textContent = input.value
      const angle = pageURL().searchParams.get('view')
      const u = pageURL(urlFor(current))
      if (angle) u.searchParams.set('view', angle)
      replacePage(u.pathname + u.search)
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(() => redraw())
    }
    el('#fields').append(label)
  }
}
let walking = false
function setWalking(on: boolean, entering = performance.now()) {
  stopShot()
  rotate(false)
  if (!panel.hidden) togglePanel()
  if (lines) {
    lines = false
    wire(false)
    active('mesh', false)
  }
  walking = on
  document.body.classList.toggle('walking', on)
  const board = current === 'shuttle'
  el('#walking').classList.toggle('aboard', on)
  el('#walking .location small').textContent = board
    ? 'GM–407'
    : '轨道城　/　07'
  el('#walking .location strong').textContent = board ? '07 号泊位' : '出发廊桥'
  el('#nearby').hidden = true
  el('#journey').hidden = board
  el('#eyes').hidden = false
  el('#view').setAttribute(
    'aria-label',
    on
      ? '第三人称，WASD 行走，Shift 跑步，拖动或方向键观察，V 切换过肩距离，Q 聚焦，E 交互'
      : '三维模型，拖动旋转，滚轮缩放',
  )
  setMode('perspective')
  enterWalk(on, entering)
}
function changeWalk(on: boolean) {
  if (!on && history.state?.fromWorkshop) {
    history.back()
    return
  }
  const key = current === 'shuttle' ? 'shuttle' : 'station'
  const u = pageURL(urlFor(key))
  if (on) u.searchParams.set('view', 'walk')
  pushPage(u.pathname + u.search, on ? { fromWorkshop: true } : {})
  open()
}
el('#enter').onclick = () => changeWalk(true)
el('#leave').onclick = () => changeWalk(false)
function open() {
  const entering = performance.now()
  if (walking) setWalking(false)
  const url = pageURL()
  const slug = url.pathname.split('/')[2] || ''
  current = ids.includes(slug) ? slug : 'station'
  document.body.dataset.model = current
  for (const key of keys) {
    const [, min, max, step] = fields[key]
    const v = Number(url.searchParams.get(key) ?? defaults[key])
    params[key] =
      v >= min && v <= max
        ? Number((Math.round((v - min) / step) * step + min).toFixed(2))
        : defaults[key]
  }
  const walk =
    url.searchParams.get('view') === 'walk' &&
    (current === 'station' || current === 'shuttle')
  const allowed =
    current === 'station'
      ? stationModes
      : current === 'ring'
        ? wheelModes
        : current === 'shuttle'
          ? [...detailModes, ...markingViews]
          : current === 'dock'
            ? dockModes
            : []
  const angle = [...allowed, ...modes].includes(
    url.searchParams.get('view') ?? '',
  )
    ? url.searchParams.get('view')
    : null
  for (const item of detailModes) el('#' + item).hidden = current !== 'shuttle'
  for (const item of dockModes) el('#' + item).hidden = current !== 'dock'
  el('#apron').hidden = current !== 'station' && current !== 'dock'
  el('#service').hidden = el('#harbor').hidden =
    current !== 'dock' && current !== 'station'
  if (!walk && !angle && !['shuttle', 'station', 'ring'].includes(current))
    replacePage(urlFor(current))
  rotate(false)
  setMode('perspective')
  el('#enter').hidden = !['station', 'gallery', 'shuttle'].includes(current)
  const entry = current === 'shuttle' ? '登艇体验' : '进入廊桥'
  el('#enter span').textContent = entry
  el('#enter').title = entry
  el('#enter').setAttribute('aria-label', entry)
  el('#movie').hidden =
    el('#drive').hidden =
    el('#below').hidden =
    el('#orbit').hidden =
    el('#approach').hidden =
      current !== 'station'
  for (const v of wheelModes)
    el('#' + v).hidden = current !== 'station' && current !== 'ring'
  el('#tune').hidden = !catalog[current].keys.length
  if (el('#tune').hidden && !panel.hidden) togglePanel()
  el('#serial').textContent =
    'GM — 0' +
    (ids.indexOf(current) + 1) +
    '   /   ' +
    (current === 'station' ? 'ASSEMBLY' : current.toUpperCase())
  el('h1').textContent =
    current === 'shuttle' ? 'GM–407 运输艇' : catalog[current].name
  document.title = catalog[current].name + ' · 星际谜案'
  for (const key of ids)
    el('#link-' + key).setAttribute(
      'aria-current',
      key === current ? 'page' : 'false',
    )
  const orbital = current === 'station' || current === 'ring'
  document.body.classList.toggle('orbital', orbital)
  if (current === 'shuttle' || orbital) setQuality(readQuality())
  redraw(!walk)
  controls()
  showMonitor(current === 'shuttle', walk, orbital)
  const suggestedView = loadPlayer(
    current === 'shuttle' && !walk,
    url,
    displayAction,
    visibleDoor,
  )
  if (walk) {
    setWalking(true, entering)
    return
  }
  const initialView = angle ?? suggestedView
  if (initialView) view(initialView)
}
const bake =
  import.meta.env.DEV &&
  pageURL().searchParams.get('bake') === 'thumbnails'
for (const key of ids) {
  const a = document.createElement('a')
  a.id = 'link-' + key
  a.innerHTML =
    '<img draggable="false" alt=""><span>' + catalog[key].name + '</span>'
  a.querySelector('img')!.src = bake
    ? thumbnail(key)
    : asset('/previews/' + key + '.png')
  a.onclick = (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    if (key !== current) {
      pushPage(urlFor(key))
      open()
    }
  }
  el('nav').append(a)
}
// Explicit authoring mode only. A normal preview builds just the selected model.
if (bake) {
  const save = document.createElement('button')
  save.textContent = '导出八张模型缩略图'
  save.onclick = () =>
    download(
      URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              Object.fromEntries(
                ids.map((key) => [
                  key,
                  el<HTMLImageElement>('#link-' + key + ' img').src,
                ]),
              ),
            ),
          ],
          { type: 'application/json' },
        ),
      ),
      'gm-workshop-thumbnails.json',
    )
  el('#actions').prepend(save)
}
start()
open()
window.onpopstate = open
for (const v of cameraModes)
  el('#' + v).onclick = () => {
    if (
      (v === 'harbor' || v === 'service' || v === 'apron') &&
      current === 'dock'
    ) {
      const target = pageURL(urlFor('station'))
      target.searchParams.set('view', v)
      pushPage(target.pathname + target.search)
      open()
    } else view(v)
  }
// The boarding stairs are on the starboard side of the 07 berth.
el('#voyage').addEventListener('click', () => {
  if (!pageURL().searchParams.has('view')) view('perspective')
})
el('#reset').onclick = () => view('perspective')
el('#rotate').onclick = () => {
  stopShot()
  rotate(!rotating)
  if (rotating) setMode('')
}
el('#mesh').onclick = () => {
  lines = !lines
  wire(lines)
  active('mesh', lines)
}
document.addEventListener('orbit', () => {
  rotate(false)
  setMode('')
})
function togglePanel() {
  panel.hidden = !panel.hidden
  active('tune', !panel.hidden)
  offset()
}
el('#tune').onclick = togglePanel
el('#defaults').onclick = () => {
  for (const k of catalog[current].keys) params[k] = defaults[k]
  replacePage(urlFor(current))
  controls()
  redraw(true)
  view('perspective')
}
el('#movie').onclick = () => {
  if (!playing) {
    rotate(false)
    if (!panel.hidden) togglePanel()
    setMode('')
    playing = true
    el('#movie span').textContent = '结束运镜'
    active('movie', true)
  }
  toggleShot()
}
document.addEventListener('endshot', () => {
  playing = false
  el('#movie span').textContent = '外景运镜'
  active('movie', false)
  setMode('perspective')
})
let timeout = 0
el('#copy').onclick = async () => {
  const json = JSON.stringify({ ...config, parameters: params }, null, 2)
  try {
    await navigator.clipboard.writeText(json)
    const o = el('output')
    o.hidden = false
    o.textContent = '已复制整站配置 · station.json'
    clearTimeout(timeout)
    timeout = window.setTimeout(() => (o.hidden = true), 2200)
  } catch {
    download(
      URL.createObjectURL(new Blob([json], { type: 'application/json' })),
      'station.json',
    )
  }
}
function download(href: string, name: string) {
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
  if (href.startsWith('blob:'))
    setTimeout(() => URL.revokeObjectURL(href), 5000)
}
el('#photo').onclick = async () => {
  const name = 'GM-' + current + '.png'
  try {
    const png = await capture()
    download(URL.createObjectURL(png), name)
  } catch {
    const label = el('output')
    label.textContent = '截图失败，请等待模型载入后重试'
    label.hidden = false
    clearTimeout(timeout)
    timeout = window.setTimeout(() => (label.hidden = true), 2300)
  }
}
el('#expand').onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : enterFullscreen()
window.onkeydown = (e) => {
  if (e.defaultPrevented) return
  if (e.key === 'Escape') {
    if (walking) {
      changeWalk(false)
      return
    }
    stopShot()
    if (!panel.hidden) togglePanel()
  }
}
