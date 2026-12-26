import type { boarding } from './boarding'
import type { WebGLInfo } from 'three'
import { FerryStats, type Metrics } from './ferryStats'
import { profiles, readQuality, type Quality } from './quality'
import { GpuTimer, RenderBudget } from './renderBudget'
import { actions, isAction } from './models/ferry/sequence'

const meter = new FerryStats(),
  hud = document.createElement('div')
hud.id = 'perf'
hud.hidden = true
hud.innerHTML =
  '<div class="perfHead"><strong>GM–407 性能</strong><button id="dismiss" aria-label="关闭性能面板">×</button></div><label id="autoScale" hidden><input id="adaptive" type="checkbox" checked> 自适应渲染 · 60 FPS</label><small id="resolution"></small><div id="rates"></div><div id="phases"></div><details id="motionPanel" hidden><summary>运动调度</summary><div id="motionCounts"></div><ol id="motionOrder"></ol></details><div id="testActions"><button id="benchmark">测试常规航程</button><button id="cargoTest" hidden>测试开箱</button><button id="saveReport">导出 JSON</button></div><small id="message"></small>'
const item = <T extends HTMLElement = HTMLElement>(id: string) =>
  hud.querySelector<T>('#' + id)!
const button = document.createElement('button')
button.id = 'monitor'
button.textContent = '性能'
const select = document.createElement('select')
select.id = 'quality'
select.ariaLabel = '画质'
for (const [key, q] of Object.entries(profiles))
  select.add(new Option('画质 · ' + q.name, key))
let onboard = false
let station = false
let frameNow = { triangles: 0, calls: 0 }
let route: 'boarding' | 'cargo' = 'boarding'
let testing = false,
  finished = false,
  last = 0,
  lastDraw = 0,
  requestedEnd = false
let quality = readQuality()
type Resources = {
  detail: string
  bytes: number
  readyMs: number
  loads: number
  evictions: number
  stopped: boolean
  motion?: ReturnType<ReturnType<typeof boarding>['motionStats']>
}
let resources: () => Resources = () => ({
  detail: '',
  bytes: 0,
  readyMs: 0,
  loads: 0,
  evictions: 0,
  stopped: false,
})
export function bindResources(read: typeof resources) {
  resources = read
}
export const monitoring = () => !hud.hidden && !finished
const adaptive = item<HTMLInputElement>('adaptive')
const budget = new RenderBudget()
let gpu: GpuTimer,
  previous = 0,
  internal = [0, 0]
export function bindPerformance(gl: WebGL2RenderingContext) {
  gpu = new GpuTimer(gl)
}
export function internalSize(w: number, h: number) {
  return (internal = [
    Math.round(w * budget.scale),
    Math.round(h * budget.scale),
  ])
}
export function resetBudget() {
  previous = 0
  budget.reset()
  gpu.reset()
}
export function suspendMeter() {
  meter.suspend()
  previous = 0
}
export function beforeDraw(time: number, area: string, walking: boolean) {
  const sample = gpu.read()
  if (sample && (!hud.hidden || testing) && !finished)
    meter.recordGpu(sample.area, sample.ms)
  const dt = previous ? time - previous : 0
  previous = time
  const resize =
    walking && adaptive.checked && dt > 0 && budget.add(dt, sample?.ms, station)
  if (walking || !hud.hidden || testing) gpu.begin(area)
  return resize
}
export function afterDraw() {
  gpu.end()
}

let completed: ReturnType<typeof snapshot> | undefined
function data() {
  return completed ?? snapshot()
}
function snapshot() {
  const canvas = document.querySelector('canvas')!
  return {
    quality,
    profile: profiles[quality],
    viewport: [innerWidth, innerHeight],
    dpr: devicePixelRatio,
    resolution: [canvas.width, canvas.height],
    finished,
    gpuTimer: gpu.supported,
    resources: resources(),
    slowest: meter.slowest(),
    ...(station ? { station: true, current: frameNow } : {}),
    ...(onboard || station
      ? {
          route,
          internalResolution: internal,
          adaptive: adaptive.checked,
          scale: budget.scale,
          minScale: budget.minScale,
          scaleChanges: budget.changes,
        }
      : {}),
    ...meter.summary(),
  }
}
function present() {
  const result = data(),
    m = result.overall
  const fmt = (v: number) => v.toFixed(1)
  item('resolution').textContent =
    profiles[result.quality].name +
    '　' +
    (result.internalResolution ?? result.resolution).join(' × ') +
    (onboard || station
      ? '　' + Math.round((result.scale ?? 1) * 100) + '%'
      : '　WebGL 2')
  const value = (name: string, v: string) =>
    '<div><span>' + name + '</span><b>' + v + '</b></div>'
  item('rates').innerHTML =
    value('平均帧率', m.frames > 1 ? fmt(m.fps) + ' FPS' : '等待连续绘制') +
    value('帧间隔 P95 / P99', fmt(m.p95) + ' / ' + fmt(m.p99) + ' ms') +
    value('最长帧', fmt(m.max) + ' ms') +
    value('超过 16.67 ms', m.overBudget + ' 帧') +
    value('慢帧 > 33.34 ms', m.slow + ' / ' + m.frames) +
    value('CPU 提交 P95', fmt(m.cpuP95) + ' ms') +
    value(
      'GPU P95',
      m.gpuP95
        ? fmt(m.gpuP95) + ' ms'
        : gpu.supported
          ? '采样中'
          : '浏览器未提供',
    ) +
    (onboard || station
      ? value(
          '缩放次数 / 最低比例',
          result.scaleChanges +
            ' / ' +
            Math.round((result.minScale ?? 1) * 100) +
            '%',
        )
      : '') +
    value('绘制调用峰值', String(m.calls)) +
    value('三角面峰值', m.triangles.toLocaleString('en-US')) +
    value('几何 / 纹理数峰值', m.geometries + ' / ' + m.textures) +
    value('当前层级', result.resources.detail) +
    (station
      ? value(
          '本帧绘制 / 三角面',
          frameNow.calls + ' / ' + frameNow.triangles.toLocaleString('en-US'),
        )
      : value('独占几何缓冲', fmt(result.resources.bytes / 1048576) + ' MiB') +
        value(
          '资源创建 / 释放',
          result.resources.loads + ' / ' + result.resources.evictions,
        )) +
    (onboard || (station && document.body.classList.contains('walking'))
      ? value('进入就绪', fmt(result.resources.readyMs) + ' ms')
      : '')
  item('phases').innerHTML = Object.entries(result.byAction)
    .map(([k, entry]) => {
      const m = entry as Metrics
      return value(
        isAction(k) ? actions[k].name : k,
        fmt(m.fps) +
          ' fps　' +
          fmt(m.p95) +
          ' ms' +
          (station && m.gpuP95 ? '　GPU ' + fmt(m.gpuP95) : ''),
      )
    })
    .join('')
  const motion = result.resources.motion
  const details = item<HTMLDetailsElement>('motionPanel')
  details.hidden = !onboard || !motion
  if (onboard && motion) {
    const q = motion.query
    const counts = item('motionCounts')
    counts.innerHTML =
      value(
        '活动 / 峰值 / 总数',
        motion.active + ' / ' + motion.peak + ' / ' + motion.registered,
      ) +
      value(
        '操作来源',
        motion.source === 'benchmark'
          ? '测试路线'
          : motion.source === 'stair-trial'
            ? '楼梯试走'
            : '玩家',
      ) +
      value('人物时间倍率', motion.scale.toFixed(2) + '×') +
      value('附近 / 精细高亮候选', q.nearby + ' / ' + q.slots) +
      value('溢出峰值', String(q.peakOverflow))
    const active = motion.doors.ids.concat(motion.cases.ids).join('、')
    const line = document.createElement('small')
    line.textContent =
      '当前目标 ' + (motion.target ?? '无') + '　运动中 ' + (active || '无')
    counts.append(line)
    const list = item('motionOrder')
    if (!list.childElementCount) {
      const labels = new Map(motion.order.map((s) => [s.id, s.label]))
      for (const system of motion.order) {
        const li = document.createElement('li')
        const upstream = system.after
          .concat(system.changedBy)
          .map((id) => labels.get(id))
          .join('、')
        li.textContent = system.label + (upstream ? ' ← ' + upstream : '')
        li.title =
          (system.clock === 'simulation' ? '人物时间' : '原速') +
          ' · 优先级 ' +
          system.priority +
          (system.changedBy.length
            ? ' · 仅变化时执行'
            : system.conditional
              ? ' · 按需执行'
              : '')
        li.append(document.createElement('b'))
        list.append(li)
      }
    }
    for (let i = 0; i < motion.order.length; i++) {
      const counter = list.children[i].lastElementChild!
      counter.textContent = String(motion.order[i].runs)
    }
  }
  select.disabled = adaptive.disabled = testing
  item('saveReport').toggleAttribute('disabled', !m.frames || testing)
  item('cargoTest').hidden = !onboard || testing
  item('benchmark').textContent = testing
    ? '停止测试'
    : onboard
      ? '测试登艇路线'
      : '测试常规航程'
  item('message').textContent = testing
    ? '采集中　' + fmt(m.seconds) + ' s · 分段显示帧率与 P95'
    : finished
      ? (route === 'cargo' ? '开箱测试完成' : '测试完成') +
        ' · 最长帧在 ' +
        (result.slowest[0]?.area ?? '—') +
        ' ' +
        (result.slowest[0]?.atSeconds ?? 0).toFixed(2) +
        ' s'
      : onboard
        ? 'P 收起 · 重新打开开始新一轮测量'
        : '测量当前视角，切换画质后重新统计'
}
function toggle(on: boolean) {
  hud.hidden = !on
  button.setAttribute('aria-pressed', String(on))
  if (on) present()
}
export function resetStats() {
  completed = undefined
  route = 'boarding'
  testing = finished = requestedEnd = false
  select.disabled = adaptive.disabled = false
  meter.reset()
  gpu?.reset()
  last = lastDraw = 0
  if (!hud.hidden) present()
}
export function mountMonitor(change: (q: Quality) => void) {
  document.querySelector('main')!.append(hud)
  const parent = document.getElementById('actions')!
  parent.insertBefore(select, document.getElementById('photo'))
  parent.insertBefore(button, document.getElementById('photo'))
  select.onchange = () => {
    quality = select.value as Quality
    const u = new URL(location.href)
    u.searchParams.set('quality', quality)
    history.replaceState(history.state, '', u.pathname + u.search)
    try {
      localStorage.setItem('gm407-quality', quality)
    } catch {}
    change(quality)
    select.blur()
  }
  adaptive.onchange = () => {
    const u = new URL(location.href)
    u.searchParams.set('adaptive', adaptive.checked ? '1' : '0')
    history.replaceState(history.state, '', u.pathname + u.search)
    document.dispatchEvent(new Event('resetscale'))
    adaptive.blur()
  }
  button.onclick = () => toggle(hud.hidden)
  window.addEventListener('keydown', (e) => {
    if (
      (!onboard && !station) ||
      e.repeat ||
      e.code !== 'KeyP' ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey
    )
      return
    if (hud.hidden && !testing) resetStats()
    toggle(hud.hidden)
  })
  document.getElementById('view')!.addEventListener('pointerdown', () => {
    if (testing && !onboard) resetStats()
  })
  document.getElementById('view')!.addEventListener(
    'wheel',
    () => {
      if (testing && !onboard) resetStats()
    },
    { passive: true },
  )
  document.getElementById('scrub')!.addEventListener('input', () => {
    if (testing && !onboard) resetStats()
  })
  item('dismiss').onclick = () => toggle(false)
  // Resource expiry can occur after the last draw. Refresh text only.
  window.addEventListener('gm-residency', () => {
    if (!hud.hidden && !finished) present()
  })
  function runRoute(source: 'boarding' | 'cargo') {
    const start = !testing
    resetStats()
    testing = start
    if (start) route = source
    document.dispatchEvent(
      new CustomEvent(start ? 'boardtest' : 'cancelboardtest', {
        detail: route,
      }),
    )
    item(source === 'cargo' ? 'cargoTest' : 'benchmark').blur()
    present()
  }
  item('cargoTest').onclick = () => runRoute('cargo')
  item('benchmark').onclick = () => {
    if (station) return
    if (onboard) return runRoute('boarding')
    if (testing) {
      testing = false
      document.getElementById('playclip')!.click()
      present()
      return
    }
    document.getElementById('reset')!.click()
    const mesh = document.getElementById('mesh')!
    if (mesh.getAttribute('aria-pressed') === 'true') mesh.click()
    document.getElementById('voyage')!.click()
    resetStats()
    testing = true
    present()
  }
  item('saveReport').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data(), null, 2)], { type: 'application/json' }),
    )
    a.download =
      (station
        ? 'orbital-city-'
        : onboard
          ? 'GM407-' + route + '-'
          : 'GM407-') +
      quality +
      '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  document.addEventListener('boardcancel', () => {
    if (onboard && testing) resetStats()
  })
  document.addEventListener('ferryend', () => {
    if (testing) requestedEnd = true
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && testing) {
      document.dispatchEvent(new Event('cancelboardtest'))
      resetStats()
    }
  })
  document.addEventListener(
    'click',
    (e) => {
      if (
        testing &&
        !onboard &&
        e.target instanceof Element &&
        e.target.closest('#ferry-player,#toolbar,#actions,#view')
      )
        resetStats()
    },
    true,
  )
}
export function showMonitor(on: boolean, walking = false, city = false) {
  station = city
  onboard = on && walking
  const container = onboard || city ? hud : document.getElementById('actions')!
  container.insertBefore(select, onboard || city ? item('autoScale') : button)
  item('autoScale').hidden = !(onboard || city)
  item('benchmark').hidden = city
  hud.querySelector('.perfHead strong')!.textContent = city
    ? '轨道城性能'
    : 'GM–407 性能'
  item('cargoTest').hidden = !onboard || testing
  adaptive.checked =
    new URLSearchParams(location.search).get('adaptive') !== '0'
  select.hidden = !(on || city)
  button.hidden = !on || onboard
  quality = readQuality()
  select.value = quality
  toggle(
    (on || city) && new URLSearchParams(location.search).get('stats') === '1',
  )
}
export function isTesting() {
  return testing
}
export function recordDraw(
  start: number,
  end: number,
  action: string,
  info: WebGLInfo,
) {
  if (hud.hidden && !testing) return
  frameNow = { triangles: info.render.triangles, calls: info.render.calls }
  if (!testing && finished) return
  if (!testing && !onboard && !station && start - lastDraw > 500) meter.reset()
  lastDraw = start
  meter.frame(
    start,
    end,
    action,
    info.render.calls,
    info.render.triangles,
    info.memory.geometries,
    info.memory.textures,
  )
  if (requestedEnd) {
    testing = requestedEnd = false
    finished = true
    completed = snapshot()
  }
  if (!hud.hidden && (end - last > 650 || finished)) {
    last = end
    present()
  }
}
