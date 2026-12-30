import { enterFullscreen, touchGame } from '../scene/phone'
import { ambience, waterCheck } from './listen'
import { parkReveal } from './reveal'
import * as T from 'three'
import { pageURL, linkTo } from '../scene/paths'
import { launch } from '../scene/launch'
import { readQuality } from '../quality'
import { FrameStats } from '../ferryStats'
import { caseAudio } from '../caseAudio'
import { createSceneRenderer } from '../rendering/film'
import { recorderOptics } from '../lighting/optics'
import { cylinder } from './hull'
import { paintAtlas } from './atlas'
import { garden } from './garden'
import { parkMaps } from './ground'
import { buildHall, hallAssets } from './hall'
import { hallZ, hallX, gateZ } from './hall/plan'
import { floorAt, walks, parkSpace, stairAt } from './walk'
import { railway } from './rail'
import { directory } from './rail/directory'
import { floorTile } from './rail/station'
import { level, route, ringLines } from './rail/network'
import { boarding } from './rail/grid'
import { standX, standZ } from './rail/service'
import { platformZ } from './plan'
import { walkingPath } from './path'
import { thirdPerson } from '../scene/thirdPerson'
import { focusClock } from '../scene/focusClock'
import { advance, walkSpeed, runSpeed } from '../models/ferry/layout'
import { parkActor } from './wearer'
import { shoePrints } from './understory'
import { lawnMargin } from './lawn'
import { sunControl } from './sunControl'
import './record.css'

export async function recording() {
  const params = pageURL().searchParams
  const here = params.get('start') ?? 'hall'
  const onRail = params.get('view') === 'rail'
  const leg = boarding(onRail ? params : new URLSearchParams())
  const destination = onRail ? leg.start.name + '站' : here === 'hall' ? '唤醒厅' : '中央公园'
  const stations = [
    ['hall', '唤醒厅'],
    ['back', '回望入口'],
    ['desk', '登记桌'],
    ['shade', '档案柜'],
    ['door', '玻璃门'],
    ['rose', '月季花径'],
    ['lake', '跨湖桥'],
    ['plaza', '喷泉广场'],
    ['park', '中央公园'],
    ['flowers', '林间花径'],
    ['metro', '公园站 A 口'],
    ['landing', '调蓄湖站'],
    ['lawn', '喷泉后草坡'],
    ['woodland', '西侧树林'],
    ['viaduct', '高架桥下'],
  ]
  const quality = readQuality()
  const touch = touchGame()
  const pauseLabel = touch ? '暂停' : '空格　暂停'
  document.title = '罗摩号 · 中央公园与城轨 ｜ 星际谜案'
  document.body.insertAdjacentHTML(
    'beforeend',
    `<main id="rama">
 <canvas id="filmback" aria-label="罗摩号白模第三人称自由行走" tabindex="0"></canvas>
 <div id="walkHud">
   <div id="filmTag"><span></span> RAMA　/　03 <b id="filmWhere"></b></div>
   <div id="railSign"><strong id="routeCode"></strong><div><b id="place"></b><small id="stopName"></small></div></div>
   <div id="service"><span id="serviceStatus"></span><span id="destination"></span><span id="timer"></span><i></i></div>
   <div id="filmBack">
     <button id="toRail">步行去车站</button>
     <button id="fieldGuide">地点与操作${touch ? '' : '　Esc'}</button>
     <button id="lines"><kbd>M</kbd> 选目的地</button><button id="tour">观景</button><button id="exitTrain">A 出站</button>
   </div>
   <div id="walkControls">
     <button id="eyes" type="button"><kbd>V</kbd><span id="eyeName">近过肩</span></button>
     <button id="activateFocus" type="button" aria-pressed="false"><kbd>Q</kbd>聚焦</button>
   </div>
   <div id="hint"><span>WASD 移动</span><span>拖动或方向键环顾</span><span>Y 调节日照</span><span>Esc 步行导航</span></div>
   <button id="nearAction" hidden></button><div id="crane" hidden><button id="pauseCrane">${pauseLabel}</button><button id="leaveCrane">${touch ? '返回' : 'Esc　返回'}</button></div><div id="notify" role="status"></div>
   <output id="meter" hidden></output>
 </div>
 <dialog id="railMap" aria-label="城轨线路图"></dialog>
 <dialog id="guide">
  <div><small>RAMA　/　03</small><button id="grade" data-control="C">${touch ? '' : '<b>C</b>'}电影调色</button><button id="continueWalk">继续行走${touch ? '' : '　Esc'}</button></div>
  <h2>步行前往</h2>
  <nav>${stations.map(([, name], i) => '<button data-stop="' + i + '"><b>' + String(i + 1).padStart(2, '0') + '</b>' + name + '</button>').join('')}</nav>
  <p>${touch ? '左手移动，右手环顾。' : 'WASD 移动，Shift 奔跑，拖动环顾。'}选择地点后沿实际道路前往，自己移动可随时接管。去车站后${touch ? '点乘梯提示' : '按 E 乘梯'}，从对面开门上站台。按 M 也可直接选目的地，自动进站乘车。</p>
  <div id="worldLinks">
    <a href="${linkTo('/rama?view=city')}">全城俯瞰 ↗</a>
    <a href="${linkTo('/preview/shuttle?view=walk')}">登艇体验 ↗</a>
    <a href="${linkTo('/preview/station')}">模型工坊 ↗</a>
    <a href="${linkTo('/opening')}">序章与剧情 ↗</a>
  </div>
  <div id="lightSwitches">
    ${[
      ['F', '手电'],
      ['G', '反弹光'],
      ['R', '地面倒影'],
      ['L', '锁定曝光'],
      ['B', '记录仪镜头'],
      ['H', '画面信息'],
      ['P', '性能'],
      ['N', '声音'],
    ]
      .filter(([key]) => !touch || key !== 'H')
      .map(
        ([key, title]) => '<button data-control="' + key + '"><b>' + key + '</b>' + title + '</button>',
      )
      .join('')}
      ${touch && document.fullscreenEnabled ? '<button id="walkFullscreen">全屏</button>' : ''}
  </div>
  ${touch ? '' : '<p>按 [ 或 ] 每次调整 0.25 EV。关闭反弹光时保持曝光，比较暗面时请留在原地。</p>'}
 </dialog></main>`,
  )
  const $ = (k: string) => document.getElementById(k)!
  const dial = sunControl($('filmBack'))
  const surface = $('filmback') as HTMLCanvasElement
  const { engine, renderer, post } = createSceneRenderer(surface)
  renderer.shadowMap.autoUpdate = false
  const camera = new T.PerspectiveCamera(72, 1, 0.039, 2600)
  camera.layers.enable(1)
  camera.layers.enable(2)
  launch.progress(16, '罗摩号 · ' + destination, '载入光照贴图与空间探针')
  const ready = Promise.all([hallAssets(), floorTile(), parkMaps().ready])
  await launch.paint()
  const atlas = paintAtlas()
  const city = cylinder(atlas, leg.line)
  const [assets, tiles] = await ready
  launch.progress(50, '罗摩号 · ' + destination, '准备公园与月季花径')
  await launch.paint()
  const park = garden(renderer, city, quality, true, true)
  const hall = buildHall(renderer, park.scene, quality, assets)
  const { actor, light, look, relax } = await parkActor(renderer, hall.room, hall.uniforms)
  launch.progress(80, '罗摩号 · ' + destination, '准备过肩镜头')
  await launch.paint()
  const optics = recorderOptics(renderer, hall.transport.u, quality)
  post.output(optics.finish)
  const sound = caseAudio()
  let field: ReturnType<typeof ambience> | undefined
  function enableAudio() {
    sound.enable()
    if (sound.context && !field) field = ambience(sound.context)
    field?.resume()
  }
  function stopAudio() {
    sound.stop()
    field?.mute()
    trains.stop()
  }
  let muted = false,
    simulation = 0,
    stride = 0,
    moving = 0
  const bench =
    import.meta.env.DEV && params.has('bench')
      ? (await import('./parkBench')).parkBench(params)
      : undefined
  function size() {
    const w = bench?.width ?? innerWidth,
      h = bench?.height ?? innerHeight
    engine.resize(w, h, quality, bench?.dpr)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  size()
  engine.watch(size)
  let time = 0,
    last = 0,
    hold = 0
  let stats: FrameStats | undefined,
    slow = 0
  let gi = true,
    flash = false,
    opening = false,
    door = 0,
    reflections = true,
    steady = false,
    fixed = false
  const meter = $('meter'),
    hud = $('walkHud'),
    near = $('nearAction'),
    help = $('hint')
  function tell(message: string) {
    $('notify').textContent = message
    hold = 2.8
  }
  const focus = focusClock()
  const pos = actor.root.position
  const contact = shoePrints(actor.root)
  const gates = { outer: true, inner: true, cockpit: true }
  const trains = railway(
    park.scene,
    camera,
    leg,
    pos,
    onRail,
    tiles,
    parkMaps().plants,
    sound,
    tell,
    () => muted,
  )
  const { journey } = trains
  const map = $('railMap') as HTMLDialogElement
  const openDirectory = directory(map, atlas.ctx.canvas, (k, to) => {
    const [x, z] = k.start.id === 'lake' ? walks.landing : walks.metro
    const path = journey.deck ? [] : walkingPath(pos, { x, z })
    if (!journey.deck && !path.length && !journey.nearLift) return false
    if (!journey.reserve(k, to, path)) return false
    if (focus.active()) focusView()
    if (!muted) enableAudio()
    tell(
      (to === k.start ? '环行一周　·　返回' : journey.deck ? '直达 · ' : '步行进站　·　直达 ') + to.name,
    )
    return true
  })
  const ground = parkSpace(() => door)
  const space: typeof ground = {
    ...ground,
    floorAt: (x, z) => (journey.lift || journey.deck ? journey.floor : floorAt(x, z)),
    clearAt: (x, z, r, gates, y) => journey.clear(x, z, r, y) ?? ground.clearAt(x, z, r, gates, y),
  }
  function focusView() {
    focus.toggle()
    $('activateFocus').setAttribute('aria-pressed', String(focus.active()))
    tell(focus.active() ? '聚焦　·　0.3×' : '恢复正常速度')
  }
  const crane = parkReveal(camera)
  const main = $('rama'),
    panel = $('crane'),
    pause = $('pauseCrane')
  function atLawn() {
    return !journey.deck && !journey.lift && Math.abs(pos.x) < 1.46 && pos.z >= 29.6 && pos.z <= 38.36
  }
  function endCrane() {
    crane.stop()
    input.take()
    main.classList.remove('watching')
    panel.hidden = true
    optics.u.first.value = 1
    surface.focus()
  }
  function direct(code: string) {
    if (code === 'KeyH' || code === 'KeyC') {
      toggle(code)
      return
    }
    crane.handle(code)
    if (!crane.playing) {
      endCrane()
      return
    }
    if (code.startsWith('Arrow')) optics.u.first.value = 1
    pause.textContent = crane.paused ? (touch ? '继续' : '空格　继续') : pauseLabel
    panel.hidden = false
    panel.classList.toggle('held', crane.paused)
  }
  function reveal() {
    if (crane.playing || guide.open || !atLawn()) return
    if (!muted) enableAudio()
    crane.start()
    input.take({ handle: direct })
    main.classList.add('watching')
    panel.hidden = false
    panel.classList.remove('held')
    pause.textContent = pauseLabel
    surface.focus()
  }
  $('leaveCrane').onclick = endCrane
  pause.onclick = () => direct('Space')
  near.onclick = () => {
    surface.focus()
    activate()
  }
  const check = waterCheck(tell)
  const input = thirdPerson(camera, actor, surface, {
    space,
    gates: () => gates,
    stairs: () => (journey.deck || journey.lift ? undefined : stairAt(pos.x, pos.z)),
    pace: (fast) =>
      journey.lift || (trains.overview && !journey.guided)
        ? 0
        : journey.guided
          ? journey.deck || journey.nearLift
            ? 2.16
            : runSpeed
          : stairAt(pos.x, pos.z)
            ? fast
              ? 1.86
              : 1.325
            : fast
              ? runSpeed
              : walkSpeed,
    floor: () => journey.floor,
    waypoint: () => journey.waypoint(),
    steer: (x, z, yaw) => {
      if (!journey.guided) return yaw
      // As the rider steps clear of the doorway, settle on the opposite
      // window. Manual look input always overrides the guided framing.
      if (journey.train && journey.destination && journey.leg.path && journey.queue.length === 1)
        return -2.48
      return Math.atan2(-x, -z)
    },
    interrupt(code) {
      if (/^(Key[AWSD]|stick)$/.test(code)) {
        if (!journey.train || journey.guided) journey.cancel()
        trains.look(false)
      }
    },
    advance: (x, z, d) => advance(pos, x * d, z * d, gates, space.clearAt),
    action: (code) => (code === 'KeyQ' ? focusView() : activate()),
    escape() {
      if (focus.active()) focusView()
      else if (trains.overview) trains.look(false)
      else if (journey.deck) showMap()
      else if (!journey.lift) showGuide()
      return true
    },
  })
  function place(id: string) {
    const [x, z, yaw, pitch] = Object.hasOwn(walks, id) ? walks[id] : walks.hall
    pos.set(x, floorAt(x, z), z)
    stride = moving = 0
    focus.reset()
    $('activateFocus').setAttribute('aria-pressed', 'false')
    input.reset(yaw, pitch)
    input.cameraStep(0, 0)
    optics.u.first.value = 1
  }
  const guide = $('guide') as HTMLDialogElement
  const fullscreen = $('walkFullscreen')
  if (fullscreen) {
    const refresh = () => {
      fullscreen.textContent = document.fullscreenElement ? '退出全屏' : '全屏'
    }
    fullscreen.onclick = () =>
      document.fullscreenElement ? document.exitFullscreen() : enterFullscreen()
    document.addEventListener('fullscreenchange', refresh)
    refresh()
  }
  function walkTo(id: string) {
    if (journey.deck || journey.lift || crane.playing) return
    const [x, z] = walks[id]
    const path = walkingPath(pos, { x, z })
    if (!path.length) {
      tell('请先走出门口，留出转身空间')
      return
    }
    journey.cancel()
    journey.queue.push(...path)
    tell('步行前往 · ' + stations.find((k) => k[0] === id)?.[1])
  }
  function station(i: number) {
    if (guide.open) guide.close()
    walkTo(stations[i][0])
  }
  function showMap() {
    if (map.open) {
      map.close()
      return
    }
    if (journey.lift || crane.playing || guide.open) return
    trains.look(false)
    // Checking the map pauses travel. Only selecting a new destination
    // or taking over movement should discard the passenger's itinerary.
    input.enable(false)
    stopAudio()
    const entrance = journey.lifts.reduce((a, b) =>
      Math.abs(pos.x - a.x) < Math.abs(pos.x - b.x) ? a : b,
    )
    const start = journey.deck ? journey.leg : route(ringLines[3], entrance.stop, 1)
    const aboard = journey.deck && journey.train
    $('railSound').textContent = muted ? '开启声音' : '关闭声音'
    openDirectory(start, {
      ground: !journey.deck,
      aboard,
      locked: journey.deck && !journey.platform && (!aboard || !journey.service.canPass),
      distance: journey.service.distance,
      target: journey.destination,
    })
  }
  map.onclose = () => {
    input.enable(true)
    surface.focus()
    last = performance.now()
    if (!muted) field?.resume()
  }
  $('lines').onclick = showMap
  $('tour').onclick = () => trains.look(!trains.overview)
  $('railSound').onclick = () => {
    toggle('KeyN')
    $('railSound').textContent = muted ? '开启声音' : '关闭声音'
  }
  $('exitTrain').onclick = () => {
    if (!journey.platform || !journey.station || journey.lift) return
    trains.look(false)
    journey.joinLift(journey.station)
  }
  $('toRail').onclick = () => {
    if (!muted) enableAudio()
    if (journey.lift) return
    if (journey.guided) {
      journey.cancel()
      return
    }
    const nearby = journey.nearLift
    if (nearby) {
      journey.joinLift(nearby)
      return
    }
    walkTo(pos.x > 117 ? 'landing' : 'metro')
  }
  guide
    .querySelectorAll<HTMLButtonElement>('[data-stop]')
    .forEach((b) => (b.onclick = () => station(Number(b.dataset.stop))))
  const switches = guide.querySelectorAll<HTMLButtonElement>('[data-control]')
  function sync() {
    const flags: Record<string, boolean> = {
      F: flash,
      G: gi,
      R: reflections,
      L: fixed || !gi,
      B: !steady,
      C: !!optics.u.filmAmount.value,
      H: !hud.hidden,
      P: !meter.hidden,
      N: !muted,
    }
    for (const button of switches)
      button.setAttribute('aria-pressed', String(flags[button.dataset.control!]))
  }
  function showGuide() {
    if (guide.open) {
      guide.close()
      return
    }
    input.enable(false)
    stopAudio()
    sync()
    guide.showModal()
  }
  $('fieldGuide').onclick = $('continueWalk').onclick = showGuide
  guide.onclose = () => {
    input.enable(true)
    if (!muted) field?.resume()
    surface.focus()
    last = performance.now()
  }
  for (const button of switches)
    button.onclick = () => {
      const code = 'Key' + button.dataset.control
      toggle(code)
      sync()
    }
  function atDoor() {
    return Math.abs(pos.x - hallX + gateZ) < 2.66 && Math.abs(pos.z - hallZ) < 2.68
  }
  function activate() {
    if (!muted) enableAudio()
    if (journey.lift) return
    if (journey.deck) {
      if (trains.overview && journey.service.phase !== 'running') trains.look(false)
      trains.activate()
      return
    }
    if (journey.guided) {
      journey.cancel()
      return
    }
    if (journey.nearLift) {
      journey.joinLift(journey.nearLift)
      return
    }
    if (check.prompt(pos)) return check.act(pos)
    if (atLawn()) return reveal()
    if (!atDoor()) return
    if (opening && Math.abs(pos.x - hallX + gateZ) < 0.53) return
    opening = !opening
    if (!muted) {
      sound.play(0.105, 0.063, 1320, 684)
      sound.play(0.86, 0.045, 715, 243, 0.048)
      sound.play(0.206, 0.115, 349, 117, 0.85)
    }
  }
  function toggle(code: string) {
    switch (code) {
      case 'KeyT':
        reveal()
        break
      case 'KeyP':
        meter.hidden = !meter.hidden
        stats = meter.hidden ? undefined : new FrameStats()
        slow = 0
        meter.textContent = '正在采样…'
        break
      case 'KeyG':
        gi = !gi
        tell(gi ? '反弹光已恢复' : '反弹光关闭　·　曝光锁定')
        break
      case 'KeyL':
        if (!gi) {
          tell('反弹光对照时已锁定曝光')
          break
        }
        fixed = !fixed
        tell(fixed ? '锁定曝光' : '自动曝光')
        break
      case 'BracketLeft':
      case 'BracketRight':
        optics.u.manualEV.value = T.MathUtils.clamp(
          optics.u.manualEV.value + (code === 'BracketLeft' ? -0.25 : 0.25),
          -2,
          2,
        )
        tell(optics.u.manualEV.value.toFixed(2) + ' EV')
        break
      case 'KeyF':
        flash = !flash
        if (!muted) sound.play(0.054, 0.066, 1610, 720)
        tell(flash ? '手电开启' : '手电关闭')
        break
      case 'KeyN':
        muted = !muted
        if (muted) stopAudio()
        else enableAudio()
        tell(muted ? '静音' : '声音开启')
        break
      case 'KeyR':
        reflections = !reflections
        tell(reflections ? '地面反射开启' : '地面反射关闭')
        break
      case 'KeyH':
        hud.hidden = !hud.hidden
        break
      case 'KeyB':
        steady = !steady
        tell(steady ? '镜头稳定' : '记录仪镜头')
        break
      case 'KeyC':
        optics.u.filmAmount.value = 1 - optics.u.filmAmount.value
        if (!hud.hidden && !crane.playing) tell(optics.u.filmAmount.value ? '电影调色' : '原始色调')
        break
    }
  }
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.altKey || e.ctrlKey) return
    if (map.open) {
      if (e.code === 'KeyM' && !(e.target instanceof HTMLInputElement)) map.close()
      return
    }
    if (!e.repeat && e.code === 'KeyM') {
      showMap()
      return
    }
    if (journey.deck && !e.repeat && e.code === 'KeyG') {
      trains.look(!trains.overview)
      return
    }
    if (e.key.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Escape') {
      if (journey.lift || journey.deck) return
      e.preventDefault()
      showGuide()
      return
    }
    const marker = Number(e.key) - 1
    if (stations[marker]) {
      if (!muted) enableAudio()
      station(marker)
      return
    }
    if (guide.open) return
    if (!muted) enableAudio()
    toggle(e.code)
  })
  window.addEventListener('blur', stopAudio)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAudio()
    else last = performance.now()
  })
  window.addEventListener('focus', () => {
    if (!muted && !guide.open && !map.open) field?.resume()
  })
  surface.addEventListener('pointerdown', () => {
    if (!muted) enableAudio()
  })
  function render(dt: number, surveyYaw?: number) {
    time += dt
    const sim = crane.paused ? 0 : dt * focus.tick(dt)
    check.tick(sim)
    simulation += sim
    trains.step(sim, input.carry)
    if (journey.guided && atDoor()) opening = true
    input.input(dt)
    const x0 = pos.x,
      z0 = pos.z
    input.move(sim)
    journey.moved()
    relax()
    input.animate(sim)
    const watching = crane.playing
    if (watching) {
      crane.tick(dt)
      if (!crane.playing) endCrane()
    } else if (trains.overview) {
      actor.fade(0)
      trains.follow()
    } else input.cameraStep(dt, focus.amount)
    if (surveyYaw !== undefined) {
      camera.rotation.set(0.057, surveyYaw, 0, 'YXZ')
      camera.fov = 93
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
    const travelled = Math.hypot(pos.x - x0, pos.z - z0)
    const speed = sim > 0 ? travelled / sim : 0
    const was = stride
    stride += travelled / (speed > 2 ? 1.22 : 0.67)
    const landed = Math.floor(stride) > Math.floor(was)
    moving = T.MathUtils.damp(moving, Math.min(1, speed / 1.42), 15, dt)
    if (!steady && !watching) {
      camera.rotateZ(0.0056 * Math.sin(stride * Math.PI) * moving)
      camera.rotateX(-0.0028 * Math.cos(stride * 2 * Math.PI) * moving)
      camera.updateMatrixWorld()
    }
    if (!opening && door > 0 && atDoor() && Math.abs(pos.x - hallX + gateZ) < 0.6) opening = true
    if (landed && !muted) {
      const p = pos
      const grass = !journey.deck && !journey.lift && lawnMargin(p.x, p.z) > 0
      const gain = speed > 2 ? 0.136 : 0.087
      sound.play(0.156, gain, grass ? 275 : 204, 83)
      sound.play(grass ? 0.214 : 0.086, gain * 0.44, grass ? 3795 : 1445, 452, 0.031)
      if (p.x > 170 && p.x < 194 && Math.abs(p.z - hallZ) < 10)
        sound.play(0.386, gain * 0.19, 803, 230, 0.086)
    }
    look(camera, dt, watching)
    const day = dial.update(sim)
    if (!journey.deck && !journey.lift) light(camera, day.direction)
    else hall.uniforms.casts.value = 0
    trains.light()
    park.update(
      simulation,
      camera,
      '',
      1,
      gi,
      hall.transport.u,
      check.pressure,
      engine.layout,
      day,
      trains.frame,
      journey.deck && !journey.lift,
      contact(simulation),
    )
    hall.transport.setSun(day.direction, day.direct, day.power)
    optics.u.solarWorld.value.copy(day.direction)
    optics.u.airLight.value.copy(day.haze).multiplyScalar(0.52 + 0.67 * day.fill)
    optics.u.skyEV.value = -1.7 * Math.max(0, 1 - day.fill)
    door = hall.update(camera, simulation, dt, opening, flash && !watching, gi, reflections)
    const x = pos.x
    const riding = journey.lift
    const trainHUD = journey.deck && !riding
    if (main.classList.contains('rail') !== trainHUD) main.classList.toggle('rail', trainHUD)
    const lift = journey.nearLift
    const place = riding
      ? (riding.descending ? '下行' : '上行') + ' · ' + Math.round(riding.height) + ' m'
      : lift
        ? lift.stop.name + '站 A 口'
        : x > 238
          ? '调蓄湖'
          : x > 116 && Math.hypot(x - 178, (pos.z - hallZ) / 0.52) > 53.5
            ? '环岛步道'
            : x > 170
              ? '唤醒厅'
              : x > 117
                ? '月季园'
                : x > 45
                  ? '调蓄湖'
                  : pos.z > 51
                    ? '高架桥下'
                    : pos.z < -53
                      ? '喷泉后草坡'
                      : x < -24
                        ? '西侧树林'
                        : x > 18 && pos.z > 3
                          ? '林间花径'
                          : '中央公园'
    if ($('filmWhere').textContent !== place) $('filmWhere').textContent = place
    if (trainHUD) trains.signs()
    $('toRail').hidden = !!riding || !!lift || journey.guided
    $('fieldGuide').hidden = !!riding
    $('lines').hidden = !!riding
    const called = journey.calledLift
    if (called && !called.atLanding(journey.deck)) {
      const wait = '等候电梯　·　' + Math.round(called.height) + ' m'
      if ($('notify').textContent !== wait) $('notify').textContent = wait
      hold = 0.5
    }
    if (hold > 0 && (hold -= dt) <= 0) $('notify').textContent = ''
    help.hidden = time > 7 || trainHUD || !!riding
    const railAction = trainHUD ? trains.prompt() : ''
    const action = riding
      ? ''
      : trainHUD
        ? railAction
          ? 'E　' + railAction
          : ''
        : journey.guided
          ? 'E　停止引导'
          : lift
            ? lift.atLanding(false)
              ? 'E　乘电梯上站台'
              : 'E　呼叫电梯'
            : atLawn()
              ? 'E　仰望生活筒'
              : atDoor() && !(door > 0 && door < 1)
                ? opening
                  ? 'E　关门'
                  : 'E　开门'
                : check.prompt(pos)
    near.hidden = watching || !action
    if (!near.hidden) {
      const label = touch ? action.replace(/^E　/, '') : action
      if (near.textContent !== label) near.textContent = label
    }
    optics.u.hold.value = Number(fixed || !gi)
    const eye = camera.position
    const inside =
      T.MathUtils.smoothstep(eye.x, 165, 171) *
      (1 - T.MathUtils.smoothstep(eye.x, 193, 197)) *
      (1 - T.MathUtils.smoothstep(Math.abs(eye.z - hallZ), 9.6, 13))
    field?.update(camera, check.pressure, focus.amount, inside)
    optics.u.roomGain.value = inside
    optics.u.scan.value = watching ? 0 : focus.amount
    optics.u.lens.value =
      steady || trainHUD ? 0 : watching ? 1 - T.MathUtils.smootherstep(camera.position.y, 1.44, 7.8) : 1
    const vehicle = journey.service
    const rapid = journey.train && vehicle.leg.path && vehicle.phase === 'running' && !trains.overview
    const exposure = rapid ? T.MathUtils.smoothstep(vehicle.speed, 48, 790) * vehicle.leg.dir * 0.218 : 0
    optics.u.cabin.value.set(journey.center, journey.floor, platformZ, exposure)
    if (surveyYaw === undefined) post.draw(park.scene, camera, time)
    else renderer.render(park.scene, camera)
  }
  function frame(now: number) {
    const elapsed = now - last
    last = now
    if (document.hidden || guide.open || map.open) return
    const start = stats ? performance.now() : 0
    const gpu = engine.frame(
      elapsed,
      'record',
      () => render(Math.min(elapsed * 0.001, 0.08)),
      optics.hdr ? 'external' : 'adaptive',
    )
    if (!stats || elapsed <= 0) return
    const { render: r, memory: m } = renderer.info
    stats.interval(elapsed)
    stats.draw(performance.now() - start, r.calls, r.triangles, m.geometries, m.textures)
    if (gpu) stats.gpu.add(gpu.ms)
    if (elapsed > 20) slow++
    if (stats.duration >= 1800) {
      const sample = stats.metrics()
      meter.textContent =
        sample.fps.toFixed(1) +
        ' fps   ' +
        r.calls +
        ' calls   ' +
        r.triangles.toLocaleString() +
        ' tris\n' +
        engine.description +
        '\n' +
        hall.bake.samples +
        ' spp · ' +
        hall.bake.depth +
        ' 次反弹\n' +
        (optics.float ? 'FP16' : '8 bit') +
        (optics.hdr ? ' → HDR' : ' → SDR') +
        '   ' +
        (gi ? 'GI ON' : 'GI OFF') +
        (fixed || !gi ? '   EV LOCK' : '')
      meter.textContent +=
        '\n' +
        slow +
        ' / ' +
        sample.frames +
        ' 帧 >20ms' +
        '    P95 ' +
        sample.p95.toFixed(1) +
        '   P99 ' +
        sample.p99.toFixed(1) +
        ' ms' +
        '\n提交 P95 ' +
        sample.cpuP95.toFixed(1) +
        ' ms' +
        (sample.gpuP95 ? '   WebGL GPU P95 ' + sample.gpuP95.toFixed(1) + ' ms' : '')
      stats = new FrameStats()
      slow = 0
    }
  }
  // Exercise the shadow projection, the RSM gather and the alternate
  // lighting programs behind the loading curtain before control is live.
  launch.progress(89, '罗摩号 · ' + destination, '校准手电与反射')
  await launch.paint()
  if (onRail) {
    pos.set(journey.center - standX, level(leg.line), platformZ - standZ)
    journey.moved()
    input.reset(Math.PI - 0.879, -0.043)
    input.cameraStep(0, 0)
  } else place(here)
  flash = true
  render(0)
  flash = false
  launch.progress(93, '罗摩号 · ' + destination, '准备周围视野')
  await launch.paint()
  await post.prepare(park.scene, camera)
  // Linking a program does not upload geometry or initialise the native
  // pipeline. Exercise the reverse and lateral views before opening input.
  const surveyTarget = new T.WebGLRenderTarget(80, 48, {
    type: optics.float ? T.HalfFloatType : T.UnsignedByteType,
    samples: engine.layout?.samples ?? 0,
  })
  try {
    for (const yaw of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
      renderer.setRenderTarget(surveyTarget)
      render(0, yaw)
      renderer.setRenderTarget(null)
      await launch.paint()
    }
  } finally {
    renderer.setRenderTarget(null)
    surveyTarget.dispose()
  }
  optics.u.first.value = 1
  render(0)
  launch.progress(96, '罗摩号 · ' + destination, '完成首帧')
  await launch.paint()
  if (bench) return bench.begin(engine, quality, optics.hdr, input.keys, pos, render)
  input.enable(true)
  if (params.get('reveal') === '1' && atLawn()) reveal()
  last = performance.now()
  renderer.setAnimationLoop(frame)
}
