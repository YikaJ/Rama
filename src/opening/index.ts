import { needsTurn, orientationEvent, touchGame, enterLandscape } from '../scene/phone'
import { linkTo, pageURL } from '../scene/paths.ts'
import { launch } from '../scene/launch'
import { serviceVisibility } from './visibility'
import { FerryStats } from '../ferryStats'
import { heatExchange } from './manifold'
import { loadSuit } from './evaRig'
import * as T from 'three'
import {
  cuts,
  openingSequence,
  shotMiddle,
  clamp,
  toPose,
  duration,
  rehearse,
  type OpeningClock,
} from './sequence'
import { loadSurfaces } from './fabric'
import { cast } from './actors'
import { director } from './camera'
import { industrialOne, interlock } from './space'
import { film, reflections } from './film'
import { gasSky } from './sky'
import { screen } from './display'
import { soundtrack } from './sound'
import { installHullMaps } from '../models/parts'
import { readQuality, dimensions, profiles } from '../quality'
import { previewActivity } from '../scene/previewActivity'
import { RenderBudget, GpuTimer } from '../renderBudget'

const url = pageURL(),
  options = url.searchParams
const ui = screen(),
  $ = ui.$
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(43, 2.19, 0.01, 40000)
const renderer = new T.WebGLRenderer({
  canvas: ui.canvas,
  alpha: false,
  antialias: false,
  powerPreference: 'high-performance',
})
renderer.setClearColor(0x000000, 1)
renderer.setPixelRatio(1)
renderer.info.autoReset = false
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.04
renderer.shadowMap.enabled = true
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.type = T.PCFSoftShadowMap
const quality = readQuality(),
  budget = new RenderBudget(),
  gpu = new GpuTimer(renderer.getContext() as WebGL2RenderingContext)
const active = previewActivity()
const post = film(renderer)
const sound = soundtrack()
const clock = openingSequence(sound.event)
installHullMaps()
const surfaceReady = loadSurfaces()
const asset = loadSuit()
const cooling = interlock(),
  world = industrialOne(),
  manifold = heatExchange()
const map = Math.min(profiles[quality].shadow, 2048)
world.sun.shadow.mapSize.set(map, map)
let workers: ReturnType<typeof cast>,
  frame: ReturnType<typeof director>,
  visibleHardware: ReturnType<typeof serviceVisibility>
const sky = gasSky(renderer)
scene.environment = reflections(renderer)
scene.environmentIntensity = 0.174
scene.add(world.frame, ...world.lights, sky.mesh)
let dirty = true,
  needsSize = true,
  anchor = 0,
  finish = 0,
  last = 0,
  ready = false
const stats = new FerryStats()
let rehearsal = false,
  sampleTime = 0
function resetMetrics() {
  stats.reset()
  sampleTime = 0
  budget.reset()
  gpu.reset()
  needsSize = dirty = true
}
let shareUrl = ''
function showExport(element: HTMLElement, data: Blob, name: string) {
  const modal = ui.$<HTMLDialogElement>('#proof')
  const link = ui.$<HTMLAnchorElement>('#saveFile')
  if (shareUrl) URL.revokeObjectURL(shareUrl)
  shareUrl = URL.createObjectURL(data)
  link.href = shareUrl
  link.download = name
  link.textContent = '保存 ' + name
  if (element instanceof HTMLImageElement || element instanceof HTMLVideoElement) element.src = shareUrl
  ui.$('#proofContent').replaceChildren(element)
  modal.showModal()
}
function report() {
  const run = {
    scene: 'cradle',
    mode: rehearsal ? 'rehearsal' : 'interactive',
    time: clock.timecode,
    actions: clock.progress + clock.serviceStage,
    viewport: [ui.stage.clientWidth, ui.stage.clientHeight],
    buffer: [post.width, post.height],
    quality,
    minScale: budget.minScale,
    changes: budget.changes,
    ...stats.summary(),
    spikes: stats.slowest(),
  }
  const json = JSON.stringify(run, null, 2)
  const pre = document.createElement('pre')
  pre.textContent = json
  pre.setAttribute('aria-label', '逐镜性能数据')
  showExport(pre, new Blob([json], { type: 'application/json' }), 'cradle-' + quality + '-metrics.json')
}
function capture() {
  if (ui.mode !== 'review' || !ready) return
  render()
  const tc = clock.timecode.toFixed(2)
  const frame = document.createElement('img')
  frame.alt = '序章原画幅 ' + tc + ' 秒'
  ui.canvas.toBlob((blob) => {
    if (blob) showExport(frame, blob, 'Cradle-' + tc + '.png')
  }, 'image/png')
  $('#frame').blur()
}
function resize() {
  const css = ui.stage.getBoundingClientRect()
  const [w, h] = dimensions(css.width, css.height, window.devicePixelRatio, quality)
  camera.aspect = css.width / css.height
  const width = Math.max(1, Math.round(w * budget.scale))
  const height = Math.max(1, Math.round(h * budget.scale))
  if (ui.canvas.width !== w || ui.canvas.height !== h || post.width !== width || post.height !== height)
    post.resize(w, h, budget.scale)
  camera.updateProjectionMatrix()
  needsSize = false
}
function drawPose(clock: OpeningClock) {
  const t = clock.time
  workers.animate(clock)
  post.lens.scan = clock.focus
  const y = frame(clock)
  if (workers.stage.visible) {
    visibleHardware(camera)
    workers.hero.frameArms(camera)
    workers.rope.resolve(camera, post.height)
    workers.line.resolve(camera, post.height)
  }
  const close = (t >= 11.17 && t < 17) || (t >= 20 && t < 22)
  cooling.visible = clock.shot !== 14 && !close
  manifold.visible = !close
  if (t >= 11.17 && t < 13) workers.partner.root.visible = workers.line.mesh.visible = false
  if ((clock.shot >= 6 && clock.shot <= 10) || clock.shot === 20) workers.service.group.visible = false
  renderer.shadowMap.needsUpdate = workers.stage.visible
  if (t < 33 || t >= 41) world.update(camera, t, clock.world, ui.stage.clientHeight, y)
  renderer.info.reset()
  post.draw(scene, camera, clock.real, world.frame, workers.stage, sky.mesh)
}
function render() {
  if (needsSize) resize()
  drawPose(clock)
  ui.update(clock, camera, workers, rehearsal)
  dirty = false
}
function inspect(seconds: number) {
  rehearsal = false
  clock.pause()
  clock.seek(seconds)
  ui.setMode('review')
  ui.review(clock)
  sound.pause()
  sound.stop()
  dirty = true
  last = 0
}
// Internal contact sheets are rendered by the very same camera / pose
// sampler as playback, including focus and lens effects. No second WebGL context.
function sheet(times: number[]) {
  const columns = times.length < 5 ? 2 : 3
  const w = columns === 2 ? 640 : 426,
    h = Math.round(w / 2.19)
  camera.aspect = w / h
  post.resize(w, h)
  needsSize = false
  const grid = document.createElement('canvas')
  grid.width = w * columns
  grid.height = h * Math.ceil(times.length / columns)
  const ctx = grid.getContext('2d')!
  ctx.font = '14px monospace'
  times.forEach((tc, i) => {
    const x = (i % columns) * w,
      y = Math.floor(i / columns) * h
    clock.seek(toPose(tc))
    render()
    ctx.drawImage(ui.canvas, x, y, w, h)
    ctx.fillStyle = 'rgba(0,0,0,.66)'
    ctx.fillRect(x, y, 63, 20)
    ctx.fillStyle = '#fff'
    ctx.fillText(tc.toFixed(2), x + 5, y + 15)
  })
  grid.style.cssText = 'max-width:100vw;max-height:100vh;display:block;'
  grid.setAttribute('aria-label', '分镜对照')
  document.body.replaceChildren(grid)
}
function play(fromStart = false, automatic = false) {
  if (!ready) return
  const reset = fromStart || ui.mode === 'intro' || ui.mode === 'ended'
  if (reset || ui.mode === 'review') {
    if (reset || clock.done) clock.seek(0)
    rehearsal = automatic
    resetMetrics()
    finish = 0
  }
  sound.playFrom(clock.time, reset || ui.mode === 'review')
  ui.setMode('playing')
  clock.pause(false)
  ui.canvas.focus({ preventScroll: true })
  dirty = true
  last = 0
}
function pause() {
  if (ui.mode !== 'playing' || clock.done) return
  clock.pause()
  sound.pause()
  stats.suspend()
  ui.setMode('paused')
  dirty = true
  last = 0
}
function advance(ms: number) {
  const startTime = performance.now()
  const dt = last ? ms - last : 0
  last = ms
  if (ui.mode === 'playing') {
    const sample = gpu.read()
    if (sample) stats.recordGpu(sample.area, sample.ms)
    if (dt > 0) {
      const time = Math.min(0.1, dt / 1000)
      if (rehearsal) rehearse(clock)
      clock.tick(time)
      if (budget.add(dt, sample?.ms, true)) needsSize = true
    }
    sound.update(clock)
    if (clock.done) {
      if (!finish) finish = ms
      if (ms - finish >= 1200) {
        clock.pause()
        sound.pause()
        ui.setMode('ended')
        if (!rehearsal)
          window.dispatchEvent(
            new CustomEvent('cradle:complete', {
              detail: { duration: clock.real, assisted: clock.assisted, misses: clock.misses },
            }),
          )
      }
    }
    dirty = true
  } else if (ui.mode === 'intro' && ms - anchor > 1000 / 24) {
    // A moving view of the coasting city precedes the actual first frame.
    clock.seek(4.32 + 0.72 * (1 - Math.cos(ms * 0.000155)))
    anchor = ms
    dirty = true
  }
  if (!dirty) return
  const area = String(clock.shot).padStart(2, '0') + ' ' + cuts[clock.shot - 1][1]
  const recording = ui.mode === 'playing' && !clock.done
  if (recording) gpu.begin(area)
  render()
  if (recording) {
    gpu.end()
    const { memory, render: r } = renderer.info
    stats.frame(
      startTime,
      performance.now(),
      area,
      r.calls,
      r.triangles,
      memory.geometries,
      memory.textures,
    )
  }
  if (!ui.text.hidden && (ms - sampleTime > 1000 || ui.mode !== 'playing')) {
    sampleTime = ms
    const { overall: total } = stats.summary()
    const spike = stats.slowest()[0]
    ui.numbers.textContent = [
      'CG  /  ' + area + '  ' + clock.timecode.toFixed(2) + ' s',
      total.seconds ? total.fps.toFixed(1) + ' FPS    P95 ' + total.p95.toFixed(1) + ' ms' : '待测',
      '最长 ' +
        total.max.toFixed(1) +
        ' ms    超时 ' +
        total.overBudget +
        ' / ' +
        Math.max(0, total.frames - 1),
      spike
        ? spike.area + '  ' + spike.atSeconds.toFixed(2) + ' s  提交 ' + spike.submitMs.toFixed(2) + ' ms'
        : '等待首帧',
      post.width +
        ' × ' +
        post.height +
        '    ' +
        Math.round(budget.scale * 100) +
        '%    ' +
        renderer.info.render.calls +
        ' draws',
      '峰值 ' +
        total.triangles.toLocaleString() +
        ' 三角面    动作 ' +
        (clock.serviceStage + clock.progress) +
        ' / 12',
    ].join('\n')
  }
}

function toggleSound() {
  sound.mute()
  ui.sound.setAttribute('aria-pressed', String(sound.muted))
  ui.sound.setAttribute('aria-label', sound.muted ? '开启声音' : '静音')
  ui.sound.blur()
}
function fullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else if (touchGame()) void enterLandscape()
  else void ui.main.requestFullscreen?.().catch(() => {})
}
let encoder: AbortController | undefined
async function exportMovie() {
  if (encoder || ui.mode !== 'review') return
  const status = $('#printing'),
    modal = ui.$<HTMLDialogElement>('#renderFilm')
  const abort = (encoder = new AbortController())
  const note = (text: string) => {
    status.textContent = text
  }
  note('正在准备渲染')
  modal.showModal()
  let movie: { name: string; data: Blob } | undefined
  try {
    const { printMovie } = await import('./movie')
    camera.aspect = 2.19
    post.resize(2560, 1169)
    movie = await printMovie(
      (state) => {
        drawPose(state)
        return ui.canvas
      },
      sound.mixdown,
      abort.signal,
      note,
    )
  } catch (error) {
    if (!abort.signal.aborted) {
      console.error(error)
      note(error instanceof Error ? error.message : '导出中断，请重试')
      $('#cancelPrint').textContent = '关闭'
    }
  } finally {
    encoder = undefined
    needsSize = dirty = true
    last = 0
    render()
    if (movie || abort.signal.aborted) modal.close()
  }
  if (movie) {
    const video = document.createElement('video')
    video.controls = true
    video.playsInline = true
    video.preload = 'metadata'
    showExport(video, movie.data, movie.name)
  }
}
function bind() {
  $('#start').onclick = () => play(true)
  const story = document.getElementById('watchStory')
  if (story) story.onclick = () => play(true, true)
  $('#resume').onclick = () => play()
  $('#replay').onclick = () => play(true, rehearsal)
  $('#returnCut').hidden = !['at', 'review', 'shot'].some((k) => options.has(k))
  $('#returnCut').onclick = () => inspect(clock.done ? 0 : clock.time)
  $('#pause').onclick = pause
  $('#fullscreen').onclick = fullscreen
  $('#watch').onclick = () => play()
  $('#demo').onclick = () => play(false, true)
  $('#frame').onclick = capture
  $('#printFilm').onclick = () => {
    $('#cancelPrint').textContent = '取消导出'
    void exportMovie()
  }
  $('#cancelPrint').onclick = () => {
    if (encoder) encoder.abort()
    else ui.$<HTMLDialogElement>('#renderFilm').close()
  }
  ui.$<HTMLDialogElement>('#renderFilm').oncancel = () => encoder?.abort()
  ui.$<HTMLDialogElement>('#proof').onclose = () => {
    ui.$('#proof').querySelector('video')?.pause()
    ui.$('#proofContent').replaceChildren()
    if (shareUrl) URL.revokeObjectURL(shareUrl)
    shareUrl = ''
  }
  $('#report').onclick = () => {
    pause()
    report()
    $('#report').blur()
  }
  $('#closeProof').onclick = () => ui.$<HTMLDialogElement>('#proof').close()
  ui.sound.onclick = toggleSound
  let climbGesture = false
  if (touchGame()) {
    $('#fullscreen').hidden = !document.fullscreenEnabled
    ui.main.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach((button) => {
      const key = button.dataset.turn!
      button.onpointerdown = (e) => {
        if (ui.mode !== 'playing') return
        e.preventDefault()
        button.setPointerCapture(e.pointerId)
        clock.press(key)
      }
      button.onpointerup = button.onpointercancel = button.onlostpointercapture = () => clock.release(key)
    })
    ui.cue.onpointerdown = (e) => {
      climbGesture = ui.mode === 'playing' && clock.cue?.kind === 'climb'
      if (climbGesture) {
        ui.cue.setPointerCapture(e.pointerId)
        clock.press('KeyW')
        clock.tick(0.001)
      }
    }
    ui.cue.onpointerup =
      ui.cue.onpointercancel =
      ui.cue.onlostpointercapture =
        () => clock.release('KeyW')
    ui.canvas.addEventListener('pointerdown', ui.visible)
  }
  ui.cue.onclick = () => {
    // A long press may span multiple rungs. Its generated click must not
    // approve the next interaction after the player lifts their finger.
    if (climbGesture || needsTurn()) return
    if (ui.mode === 'review') play()
    if (clock.cue?.kind === 'catch' && !clock.aligned) return
    const key = clock.cue?.kind === 'focus' ? 'KeyQ' : clock.cue?.kind === 'climb' ? 'KeyW' : 'KeyE'
    clock.press(key)
    if (key === 'KeyW') clock.tick(0.001)
    clock.release(key)
    ui.canvas.focus({ preventScroll: true })
  }
  ui.select.onchange = () => {
    inspect(shotMiddle(Number(ui.select.value)))
    ui.select.blur()
  }
  ui.timeline.oninput = () => inspect(toPose(Number(ui.timeline.value)))
  ui.timeline.onchange = () => ui.timeline.blur()
  $('#before').onclick = () => inspect(shotMiddle(Math.max(1, clock.shot - 1)))
  $('#after').onclick = () => inspect(shotMiddle(Math.min(20, clock.shot + 1)))
  window.addEventListener('resize', () => {
    needsSize = dirty = true
  })
  window.addEventListener('keydown', (e) => {
    if (needsTurn()) return
    if (
      encoder ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      ui.$<HTMLDialogElement>('#proof').open ||
      ui.$<HTMLDialogElement>('#renderFilm').open
    )
      return
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return
    if (e.target instanceof HTMLAnchorElement && e.code === 'Enter') return
    if (ui.mode === 'intro' && e.code === 'KeyB' && !e.repeat) {
      $('#boardShip').click()
      return
    }
    const code = e.code
    if (
      ![
        'Escape',
        'Enter',
        'Space',
        'KeyM',
        'KeyE',
        'KeyP',
        'KeyA',
        'KeyD',
        'KeyQ',
        'KeyW',
        'ArrowUp',
        'KeyF',
        'ArrowLeft',
        'ArrowRight',
      ].includes(code)
    )
      return
    e.preventDefault()
    if (e.repeat) return
    if (code === 'KeyM') {
      toggleSound()
      return
    }
    if (code === 'KeyF') {
      fullscreen()
      return
    }
    if (code === 'KeyP') {
      ui.stats()
      dirty = true
      return
    }
    if (code === 'Escape' || code === 'Space') {
      if (ui.mode === 'playing') pause()
      else if (ui.mode === 'paused' || ui.mode === 'review' || code === 'Space') play()
      else location.href = linkTo('/preview/station')
      return
    }
    if (ui.mode === 'review' && code === 'ArrowLeft') {
      $('#before').click()
      return
    }
    if (ui.mode === 'review' && code === 'ArrowRight') {
      $('#after').click()
      return
    }
    if (ui.mode !== 'playing') {
      if (code === 'Enter' || code === 'KeyE') play()
      return
    }
    if (!rehearsal) clock.press(code)
  })
  window.addEventListener('keyup', (e) => clock.release(e.code))
  window.addEventListener('pointermove', ui.visible)
  window.addEventListener(orientationEvent, () => {
    clock.release()
    if (needsTurn()) pause()
    last = 0
    dirty = true
  })
  window.addEventListener('blur', () => {
    clock.release()
    pause()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
    last = 0
  })
  window.addEventListener('pagehide', () => {
    encoder?.abort()
    if (shareUrl) URL.revokeObjectURL(shareUrl)
    sound.pause()
    clock.pause()
  })
}
function drawLoop(ms: number) {
  if (encoder || needsTurn() || document.hidden || (!dirty && !active.active(ms))) {
    last = 0
    stats.suspend()
    return
  }
  if (active.resumed()) {
    last = 0
    dirty = true
  }
  advance(ms)
}
// Let the driver allocate both native-size HDR surfaces and finish the
// initial shaders before making the first playable frame available. Poll
// the fence across frames, never spin or block the UI with gl.finish().
async function primeFramebuffers() {
  needsSize = true
  for (const pose of [1.8, 10.19, 46.84]) {
    clock.seek(pose)
    render()
  }
  const gl = renderer.getContext() as WebGL2RenderingContext
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!fence) return
  const t0 = performance.now()
  gl.flush()
  try {
    while (
      !document.hidden &&
      !gl.isContextLost() &&
      performance.now() - t0 < 3000 &&
      gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED
    )
      await new Promise<number>((resolve) => requestAnimationFrame(resolve))
  } finally {
    gl.deleteSync(fence)
  }
}
async function start() {
  // Prepare the actual camera path in a small HDR target. This does not
  // publish any QTE, advance audio or show a shot out of order.
  bind()
  const [, source] = await Promise.all([
    surfaceReady,
    asset,
    sound.ready.catch(() => {
      ui.sound.title = '部分音频载入失败'
    }),
  ])
  launch.progress(87, '正在组装检修现场', '舱外服与机械装置')
  await launch.paint()
  workers = cast(source)
  visibleHardware = serviceVisibility(workers.rib.detail, cooling, manifold)
  workers.stage.add(cooling, manifold)
  scene.add(workers.stage)
  frame = director(camera, workers, post.lens, sky)
  const box = ui.stage.getBoundingClientRect()
  camera.aspect = box.width / box.height
  post.resize(128, 58)
  needsSize = false
  ui.canvas.style.visibility = 'hidden'
  const poses = [
    0.611,
    shotMiddle(1),
    5,
    7.325,
    8.4,
    10.45,
    10.82,
    11.5,
    12.24,
    14.7,
    17.61,
    18.85,
    20.5,
    21.5,
    22.5,
    23.5,
    24.5,
    25.5,
    27.5,
    29.65,
    32,
    42.4,
    46.8,
    50.9,
  ]
  for (const [i, t] of poses.entries()) {
    clock.seek(t)
    render()
    launch.progress(
      89 + (9 * (i + 1)) / poses.length,
      '正在准备镜头',
      i + 1 + ' / ' + poses.length + ' 个机位',
    )
    if (i % 6 === 0) await launch.paint()
  }
  launch.progress(99, '正在生成首帧', '工业一号舰')
  await launch.paint()
  await primeFramebuffers()
  ui.canvas.style.visibility = ''
  needsSize = true
  ready = true
  const frames = options
    .get('frames')
    ?.split(',')
    .slice(0, 12)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= duration)
  if (frames?.length) return sheet(frames)
  if (options.has('shot') || options.has('at') || options.has('review')) {
    const id = Math.floor(clamp(Number(options.get('shot')) || 1, 1, 20))
    const t = options.has('at')
      ? toPose(clamp(Number(options.get('at')) || 0, 0, duration))
      : shotMiddle(id)
    inspect(t)
  } else {
    clock.seek(4.65)
    ui.setMode('intro')
  }
  if (options.has('stats')) ui.stats()
  render()
  renderer.setAnimationLoop(drawLoop)
}
export const sceneReady = start()
