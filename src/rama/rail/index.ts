import * as T from 'three'
import { film } from '../../opening/film'
import { launch } from '../../scene/launch'
import { pageURL, linkTo, replacePage } from '../../scene/paths'
import { thirdPerson } from '../../scene/thirdPerson'
import { needsTurn, touchGame, orientationEvent } from '../../scene/phone'
import { focusClock } from '../../scene/focusClock'
import { mannequin } from '../../models/mannequin'
import { advance, runSpeed, walkSpeed } from '../../models/ferry/layout'
import { dimensions, readQuality, profiles } from '../../quality'
import { RenderBudget, GpuTimer } from '../../renderBudget'
import { caseAudio } from '../../caseAudio'
import { horizon } from '../horizon'
import { cylinder } from '../hull'
import { paintAtlas } from '../atlas'
import { group } from '../kit'
import { materials } from './palette'
import { distantStation, guideway, railFrame, trackFrame } from './track'
import { streets } from './streets'
import { leafCards, plantsForScene } from '../plantAsset'
import { atArc } from '../plan'
import { rollingStock } from './train'
import { floorTile, terminal } from './station'
import {
  digits,
  exitsAt,
  directionOf,
  itinerary,
  linkFor,
  route,
  level,
  turnRadius,
  locationAt,
} from './network'
import {
  otherTrack,
  RailService,
  standX,
  standZ,
  nearestDoor,
  platformClear,
  wall,
  inThreshold,
  ramp,
  type Position,
} from './service'
import { directory } from './directory'
import { traction } from './sound'
import '../record.css'
import './rail.css'

const get = (key: string) => document.getElementById(key)!
export async function urbanRail() {
  const params = pageURL().searchParams,
    leg = itinerary(params)
  const touch = touchGame()
  const key = (bind: string, name: string) => (touch ? name : '<kbd>' + bind + '</kbd> ' + name)
  document.title = '罗摩号 · 城内轨道交通'
  document.body.insertAdjacentHTML(
    'beforeend',
    `
 <main id="rama" class="rail">
   <canvas id="filmback" aria-label="罗摩号城轨站台与观景列车" tabindex="0"></canvas>
   <div id="walkHud">
    <div id="railSign"><strong id="routeCode"></strong><div><b id="place"></b><small id="stopName"></small></div></div>
    <div id="filmBack"><button id="lines">${key('M', '线路图')}</button><button id="tour">${key('G', '观景')}</button><a id="exitTrain">A 出站</a></div>
    <div id="service"><span id="serviceStatus"></span><span id="destination"></span><span id="timer"></span><i></i></div>
    <div id="hint"><span>WASD 移动　Shift 奔跑</span><span>拖动环顾　C 调色</span></div>
    <div id="walkControls"><button id="eyes"><kbd>V</kbd><span id="eyeName">近过肩</span></button><button id="activateFocus"><kbd>Q</kbd>聚焦</button></div>
    <button id="nearAction"></button>
    <div id="notify" role="status"></div><output id="meter" hidden></output>
   </div>
   <div id="railFade"></div>
   <dialog id="railMap" aria-label="城轨线路图"></dialog>
 </main>`,
  )
  const root = get('rama'),
    surface = get('filmback') as HTMLCanvasElement
  const hud = get('walkHud'),
    near = get('nearAction'),
    tour = get('tour'),
    exit = get('exitTrain') as HTMLAnchorElement
  const map = get('railMap') as HTMLDialogElement,
    openDirectory = directory(map)
  const meter = get('meter'),
    focus = focusClock()
  const renderer = new T.WebGLRenderer({ canvas: surface, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.98
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.info.autoReset = false
  const quality = readQuality(),
    post = film(renderer)
  post.lens.daylight = 0.63
  const budget = new RenderBudget(),
    timer = new GpuTimer(renderer.getContext() as WebGL2RenderingContext)
  const scene = new T.Scene(),
    stage = group(scene)
  const camera = new T.PerspectiveCamera(59, 1, 0.033, 1860)
  function resize() {
    const [w, h] = dimensions(innerWidth, innerHeight, devicePixelRatio, quality)
    post.resize(w, h, budget.scale)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)
  const actor = mannequin()
  launch.progress(11, '城内轨道交通', '准备列车与站台')
  const ready = Promise.all([floorTile(), plantsForScene(), actor.mount(stage)])
  await launch.paint()
  const city = cylinder(paintAtlas(), leg.line),
    position = new T.Matrix4()
  const [tile, plants] = await ready
  actor.root.traverse((o) => {
    if (o instanceof T.SkinnedMesh) o.castShadow = true
  })
  launch.progress(48, leg.start.name + '站', '定位生活筒与列车轨道')
  await launch.paint()
  const frame = railFrame(leg, 0, position)
  const sky = new T.WebGLCubeRenderTarget(quality === 'low' ? 256 : 512, {
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
  })
  const probe = new T.CubeCamera(2, 79000, sky)
  probe.position.setFromMatrixPosition(frame)
  probe.quaternion.setFromRotationMatrix(frame)
  probe.update(renderer, city)
  scene.environment = sky.texture
  scene.environmentIntensity = 0.77
  scene.fog = new T.FogExp2(0xa8c4c5, 0.00157)
  const skyline = horizon(renderer, city, stage, sky.texture, quality)
  const sun = new T.DirectionalLight(0xffe0ac, 3.67)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(Math.min(3072, profiles[quality].shadow))
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 19, bottom: -19, near: 0.2, far: 148 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.011
  sun.shadow.bias = -0.00014
  const fill = new T.DirectionalLight(0xc0e5ff, 1.04)
  fill.position.set(0, 3, -5)
  scene.add(sun, sun.target, fill, new T.HemisphereLight(0xd4ecff, 0xd0a678, 1.44))
  const palette = materials()
  const track = guideway(stage, palette, leg)
  const roadside = streets(stage, leg, palette, leafCards(plants.leaves0))
  const stops = leg.line.stops.map((stop) => ({
    stop,
    proxy: distantStation(stage, palette, level(leg.line)),
  }))
  const platform = terminal(stage, palette, tile, plants, level(leg.line))
  launch.progress(70, '列车就绪', '接通站台播报与车门联锁')
  await launch.paint()
  const train = rollingStock(stage, palette)
  const otherFrame = group(stage, 0, 0, otherTrack)
  otherFrame.rotation.y = Math.PI
  const opposite = rollingStock(otherFrame, palette)
  const p = actor.root.position
  p.set(standX, 0, standZ)
  const sound = caseAudio()
  let motor: ReturnType<typeof traction> | undefined
  let time = 0,
    simulation = 0,
    notice = 0,
    last = 0,
    steps = 0,
    skip = -1,
    muted = false
  const guided: Position[] = []
  let waiting = false,
    overview = false,
    intro = params.get('intro') !== '0'
  const service = new RailService(leg, (event) => {
    if (event === 'arrival') {
      const k = service.leg
      replacePage(linkFor(k))
      announce('到达' + k.start.name + '站　·　请从右侧车门下车')
      if (overview) cinematic(false)
    }
    if (event === 'hold') announce('请让开车门')
    if (!muted) {
      if (event === 'opening') sound.play(0.92, 0.093, 1450, 233)
      if (event === 'closing') sound.play(1.03, 0.1, 287, 1385)
      if (event === 'depart') sound.play(1.08, 0.17, 66, 147)
      if (event === 'lastCall') chime([783, 783, 783])
      if (event === 'arrival') chime([659, 880])
    }
  })
  function announce(s: string) {
    notice = 3.2
    get('notify').textContent = s
  }
  function chime(notes: number[]) {
    const ctx = sound.context
    if (!ctx || ctx.state !== 'running') return
    for (const [i, hz] of notes.entries()) {
      const bell = ctx.createOscillator(),
        gain = ctx.createGain(),
        when = ctx.currentTime + i * 0.267
      bell.frequency.value = hz
      gain.gain.setValueAtTime(0, when)
      gain.gain.linearRampToValueAtTime(0.062, when + 0.011)
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.591)
      bell.connect(gain).connect(ctx.destination)
      bell.start(when)
      bell.stop(when + 0.61)
    }
  }

  const inside = () => p.z < wall - 0.56
  const between = () => inThreshold(p)
  const onPlatform = () => !inside() && !between()
  const atExit = () => Math.abs(p.x) < 3.55 && p.z > 5.9
  const gates = { inner: true, outer: true, cockpit: true }
  const space = {
    floorAt: () => 0,
    minimumOrbit: 1.21,
    clearAt: (x: number, z: number, r: number, _gates: unknown, eye?: number) =>
      platformClear(x, z, r, service.door, eye),
  }
  const input = thirdPerson(camera, actor, surface, {
    gates: () => gates,
    space,
    pace: (fast) => (guided.length ? 2.21 : fast ? runSpeed : walkSpeed),
    floor: () => 0,
    advance: (x, z, d) => advance(p, x * d, z * d, gates, space.clearAt),
    waypoint() {
      while (guided.length && Math.hypot(p.x - guided[0].x, p.z - guided[0].z) < 0.045) guided.shift()
      return guided[0]
    },
    steer: (x, z, yaw) => (guided.length ? Math.atan2(-x, -z) : yaw),
    action: (code) => (code === 'KeyQ' ? setFocus() : activate()),
    escape() {
      if (focus.active()) setFocus()
      else showDirectory()
      return true
    },
    tour: () => cinematic(!overview),
    interrupt(code) {
      if (code === 'pointer' || code === 'KeyQ' || code === 'KeyV' || code.startsWith('Arrow'))
        intro = false
      if (/^(Key[AWSD]|blur|stick)$/.test(code)) {
        intro = waiting = false
        guided.length = 0
      }
    },
  })
  function setFocus() {
    focus.toggle()
    get('activateFocus').setAttribute('aria-pressed', String(focus.active()))
    announce(focus.active() ? '聚焦　·　0.3×' : '恢复正常速度')
  }
  function cross() {
    waiting = false
    const x = nearestDoor(p.x)
    if (onPlatform()) {
      if (p.z > 6.2) guided.push({ x: p.x, z: 5.96 })
      guided.push({ x, z: 3.35 }, { x, z: 0 }, { x: x - 0.745, z: 0 })
    } else {
      if (inside() && Math.abs(p.z) > 0.37) guided.push({ x: p.x, z: 0 })
      guided.push({ x, z: inside() ? 0 : p.z }, { x, z: 4.45 })
    }
  }
  function activate() {
    intro = false
    if (guided.length || waiting) {
      waiting = false
      guided.length = 0
      return
    }
    if (service.canSkip) {
      if (skip < 0) skip = 0
      return
    }
    if (service.phase === 'running') return
    if (onPlatform() && atExit()) return exit.click()
    if (service.canPass) cross()
    else if (onPlatform()) {
      waiting = true
      if (
        service.phase === 'leaving' ||
        service.phase === 'waiting' ||
        (service.phase === 'arriving' && service.x > 10)
      )
        skip = 0
      announce('列车停稳开门后上车')
    }
  }
  function cinematic(on: boolean) {
    intro = false
    overview = on
    root.classList.toggle('railTour', on)
    if (on) {
      waiting = false
      guided.length = 0
      focus.reset()
      get('activateFocus').setAttribute('aria-pressed', 'false')
    }
    input.take(
      on
        ? {
            handle: (code) => {
              if (code === 'KeyH') hud.hidden = !hud.hidden
              if (code === 'KeyE' && service.canSkip) activate()
              if (code === 'KeyG' || code === 'Escape') cinematic(false)
            },
          }
        : undefined,
    )
    if (!on) input.cameraStep(0, 0)
    tour.innerHTML = on ? '回到角色' : key('G', '观景')
  }
  function showDirectory() {
    if (map.open) return
    intro = false
    if (overview) cinematic(false)
    input.enable(false)
    waiting = false
    guided.length = 0
    sound.stop()
    motor?.stop()
    openDirectory(service.leg, !onPlatform())
  }
  map.onclose = () => {
    input.enable(true)
    surface.focus({ preventScroll: true })
    last = performance.now()
  }
  near.onclick = () => {
    near.blur()
    activate()
  }
  tour.onclick = () => {
    tour.blur()
    cinematic(!overview)
  }
  get('lines').onclick = showDirectory
  window.addEventListener('keydown', (e) => {
    if (needsTurn() || e.defaultPrevented || e.repeat || e.metaKey || e.altKey || e.ctrlKey) return
    if (map.open) {
      if (e.code === 'KeyM') map.close()
      return
    }
    if (e.code === 'KeyM') showDirectory()
    if (e.code === 'KeyH') hud.hidden = !hud.hidden
    if (e.code === 'KeyP') meter.hidden = !meter.hidden
    if (e.code === 'KeyC') post.amount.value = 1 - post.amount.value
    if (e.code === 'Space') intro = false
  })
  function release() {
    input.release()
    guided.length = 0
    waiting = false
    sound.stop()
    motor?.stop()
    last = performance.now()
  }
  window.addEventListener('blur', release)
  window.addEventListener(orientationEvent, release)
  document.addEventListener('visibilitychange', release)
  const arm = () => {
    if (muted || map.open || needsTurn()) return
    sound.enable()
    if (sound.context) motor ??= traction(sound.context)
  }
  get('railSound').onclick = () => {
    muted = !muted
    get('railSound').textContent = muted ? '开启声音' : '关闭声音'
    if (muted) {
      sound.stop()
      motor?.stop()
    }
  }
  window.addEventListener('pointerdown', arm, { passive: true })
  window.addEventListener('keydown', arm, true)

  function write(id: string, s: string) {
    const node = get(id)
    if (node.textContent !== s) node.textContent = s
  }
  let ticket = ''
  function signs(dt: number) {
    const { leg: k, phase, dwell, eta } = service
    const moving = phase === 'running'
    const id = k.line.id + k.start.id + k.dir
    if (id !== ticket) {
      ticket = id
      write('routeCode', k.line.id)
      root.style.setProperty('--route', k.line.tint)
      const where = exitsAt(k.start)
      exit.href = linkTo(where.url)
      exit.title = where.label
      write('destination', directionOf(k) + '　·　' + k.end.name)
    }
    exit.hidden = !onPlatform()
    const name = moving ? k.end : k.start
    write('place', (moving ? '下一站　' : '') + name.name)
    write('stopName', name.en.toUpperCase())
    const status = moving
      ? service.eta < 9
        ? '即将到站'
        : Math.round(service.speed * 3.6) + ' km/h'
      : service.blocked
        ? '请让开车门'
        : phase === 'closing'
          ? '车门关闭中'
          : phase === 'arriving'
            ? '列车进站'
            : phase === 'waiting' || phase === 'leaving'
              ? '候车中'
              : service.canPass
                ? dwell < 3
                  ? '即将关门'
                  : inside()
                    ? '已上车'
                    : '请上车'
                : '正在开门'
    const clock = moving
      ? Math.floor(eta / 60) + '′' + digits(eta % 60) + '″'
      : phase === 'boarding'
        ? Math.ceil(dwell) + ' s'
        : ''
    write('serviceStatus', status)
    write('timer', clock)
    get('service').style.setProperty(
      '--progress',
      String(moving ? service.distance / k.distance : phase === 'boarding' ? clamp01(dwell / 25) : 0),
    )
    const until = service.distance > k.distance / 2
    platform.info(until ? route(k.line, k.end, k.dir) : k, moving ? '列车运行中' : status, clock)
    const action = guided.length
      ? '停止行走'
      : waiting
        ? '取消候车'
        : moving
          ? service.canSkip
            ? '快进至到站'
            : ''
          : atExit()
            ? 'A 口出站'
            : service.canPass
              ? inside()
                ? '下车'
                : between()
                  ? '回到站台'
                  : '上车'
              : onPlatform()
                ? phase === 'arriving'
                  ? '到站后上车'
                  : '等下一班'
                : ''
    near.hidden = !action || (overview && !service.canSkip)
    if (!near.hidden) write('nearAction', touch ? action : 'E　' + action)
    get('hint').hidden = time > 12 || inside() || overview
    if (notice > 0 && (notice -= dt) <= 0) get('notify').textContent = ''
  }
  function clamp01(n: number) {
    return Math.max(0, Math.min(1, n))
  }

  const handoffEye = new T.Vector3(),
    handoffAim = new T.Quaternion()
  function directCamera(dt: number) {
    if (time > 6.72) intro = false
    if (intro || overview) {
      const run = service.phase === 'running'
      actor.fade(0)
      if (run) {
        // A fixed tracking dolly draws alongside the leading observation
        // car once it is clear of the canopies. Avoid the departing roof.
        const outside = ramp(Math.min(service.distance, service.leg.distance - service.distance) / 58)
        const track = -38.2 - 4.7 * outside
        camera.position.set(track, 1.84 + 4.86 * outside, 5.67 + 12.4 * outside)
        camera.lookAt(-19.8, 1.369, -1.42)
        camera.fov = 55 - 0.3 * outside
      } else {
        const pan = intro ? ramp(time / 6.72) : 0.62 + 0.33 * Math.sin(simulation * 0.217)
        camera.position.set(-40.35 + pan * 1.53, 1.711 - 0.18 * pan, 5.86 - 0.183 * pan)
        camera.lookAt(-19, 1.056, -2.72)
        camera.fov = 53 - 1.4 * pan
        if (intro && time > 5.31) {
          const amount = ramp((time - 5.31) / 1.41)
          const fov = camera.fov
          handoffEye.copy(camera.position)
          handoffAim.copy(camera.quaternion)
          input.cameraStep(0, 0)
          camera.position.lerp(handoffEye, 1 - amount)
          camera.quaternion.slerp(handoffAim, 1 - amount)
          camera.fov = T.MathUtils.lerp(fov, camera.fov, amount)
          actor.fade(ramp((amount - 0.47) / 0.48))
        }
      }
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    } else input.cameraStep(dt, focus.amount)
  }
  let lastDistance = 0,
    way = 0
  function update(dt: number) {
    time += dt
    const sim = dt * focus.tick(dt)
    simulation += sim
    if (skip >= 0) {
      const before = skip
      skip += dt
      if (before < 0.36 && skip >= 0.36) {
        if (service.phase === 'running') service.skip()
        else if (waiting) service.nextTrain()
      }
      get('railFade').style.opacity = String(ramp(skip / 0.34) * (1 - ramp((skip - 0.42) / 0.43)))
      if (skip > 0.9) skip = -1
    }
    service.step(sim, p, !!guided.length)
    if (waiting && service.phase === 'leaving' && skip < 0) skip = 0
    if (document.hasFocus() && !muted)
      motor?.update(service.phase === 'waiting' ? 0 : service.speed, inside())
    if (waiting && service.canPass) cross()
    const here = service.leg,
      d = service.distance,
      range = here.distance
    // At the ends of a longitudinal line the cab at the other end takes
    // over. Keep the local frame fixed so the world does not turn 180°.
    const direction = here.dir * leg.dir
    const stationX = (d < range * 0.5 ? d : d - range) * direction
    platform.root.visible = Math.abs(stationX) < 149
    trackFrame(platform.root, stationX, here.line.ring)
    const at = locationAt(here, d)
    for (const { proxy, stop } of stops) {
      const x = (here.line.ring ? turnRadius * atArc(at.s - stop.s) : at.a - stop.a) * leg.dir
      proxy.visible = Math.abs(x) >= 149 && Math.abs(x) < 1140
      if (proxy.visible) trackFrame(proxy, x, here.line.ring)
    }
    train.update(here, service.x * direction, service.door, service.dwell < 2.65, direction)
    train.car.visible = service.phase !== 'waiting'
    trackFrame(train.car, service.x * direction, here.line.ring)
    const otherTime = (simulation + 9) % 42
    const offset =
      otherTime < 16 ? 0.94 * (16 - otherTime) ** 2 : otherTime < 26 ? 0 : -0.94 * (otherTime - 26) ** 2
    const reverse = route(here.line, here.start, here.dir === 1 ? -1 : 1)
    const otherX = offset - stationX
    opposite.update(reverse, otherX, ramp(otherTime - 16) * ramp(26 - otherTime), otherTime > 23)
    otherFrame.visible = Math.abs(otherX) < 182
    trackFrame(opposite.car, otherX, here.line.ring)
    if (d >= lastDistance) way += (d - lastDistance) * direction
    track(way)
    roadside(way, simulation)
    const x = p.x,
      z = p.z
    input.input(dt, true)
    input.move(sim)
    input.animate(sim)
    directCamera(dt)
    const stride = Math.hypot(p.x - x, p.z - z)
    steps += stride
    if (steps > 0.74) {
      steps %= 0.74
      if (!muted) {
        sound.play(0.116, 0.099, 296, 99)
        sound.play(0.091, 0.036, 2114, 622, 0.041)
      }
    }
    const angle = camera.position.x
    sun.target.position.set(angle, 0, 0)
    sun.position.set(angle - 21.72, 42.52, -43.56)
    if (d !== lastDistance || dt === 0) railFrame(here, d, position, leg.dir)
    lastDistance = d
    if (d > 0) city.transit(simulation)
    skyline(camera, position)
    signs(dt)
    post.lens.scan = focus.amount
    post.draw(scene, camera, time)
  }
  let elapsed = 0,
    frames = 0
  function frameLoop(now: number) {
    const ms = now - last
    last = now
    if (map.open || needsTurn() || document.hidden || ms <= 0) return
    const sample = timer.read()
    if (budget.add(ms, sample?.ms, true)) resize()
    renderer.info.reset()
    timer.begin('rail')
    update(Math.min(0.08, 0.001 * ms))
    timer.end()
    if (ms < 500) {
      elapsed += ms
      frames++
      if (elapsed > 0.91e3) {
        const { calls, triangles } = renderer.info.render
        meter.textContent =
          ((1000 * frames) / elapsed).toFixed(1) +
          ' fps   ' +
          calls +
          ' calls   ' +
          triangles.toLocaleString() +
          ' tris\n' +
          post.width +
          ' × ' +
          post.height +
          (sample ? '  GPU ' + sample.ms.toFixed(1) + ' ms' : '')
        elapsed = frames = 0
      }
    }
  }
  launch.progress(91, leg.start.name + '站', '校准到站时刻')
  await launch.paint()
  input.enable(true)
  input.reset(-0.879, -0.043)
  input.cameraStep(0, 0)
  update(0)
  last = performance.now()
  renderer.setAnimationLoop(frameLoop)
}
