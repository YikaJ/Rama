import { enterLandscape, needsTurn, orientationEvent, touchGame } from '../scene/phone'
import { ambience, waterCheck } from './listen'
import { parkReveal } from './reveal'
import * as T from 'three'
import { pageURL, linkTo } from '../scene/paths'
import { launch } from '../scene/launch'
import { dimensions, readQuality } from '../quality'
import { RenderBudget, GpuTimer } from '../renderBudget'
import { caseAudio } from '../caseAudio'
import { film } from '../opening/film'
import { recorderOptics } from '../lighting/optics'
import { cylinder } from './hull'
import { paintAtlas } from './atlas'
import { garden } from './garden'
import { parkMaps } from './ground'
import { buildHall, hallAssets } from './hall'
import { hallZ, hallX, gateZ } from './hall/plan'
import { floorAt, walks, parkSpace, stairAt } from './walk'
import { atStation } from './grounds'
import { thirdPerson } from '../scene/thirdPerson'
import { focusClock } from '../scene/focusClock'
import { advance, walkSpeed, runSpeed } from '../models/ferry/layout'
import { parkActor } from './wearer'
import './record.css'

export async function recording() {
  const params = pageURL().searchParams
  const here = params.get('start') ?? 'hall'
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
  ]
  const quality = readQuality()
  const touch = touchGame()
  const pauseLabel = touch ? '暂停' : '空格　暂停'
  document.title = '罗摩号 · 第三次唤醒 ｜ 第三人称漫游'
  document.body.insertAdjacentHTML(
    'beforeend',
    `<main id="rama">
 <canvas id="filmback" aria-label="罗摩号白模第三人称自由行走" tabindex="0"></canvas>
 <div id="walkHud">
   <div id="filmTag"><span></span> RAMA　/　03 <b id="filmWhere"></b></div>
   <div id="filmBack"><a id="toRail" href="${linkTo('/rama?view=rail')}">R04 城轨</a><button id="fieldGuide">位置与操作${touch ? '' : '　Esc'}</button><a href="${linkTo(here === 'park' || here === 'metro' || here === 'plaza' ? '/rama?view=park' : '/rama?view=rose')}">返回全景 ↗</a></div>
   <div id="walkControls">
     <button id="eyes" type="button"><kbd>V</kbd><span id="eyeName">近过肩</span></button>
     <button id="activateFocus" type="button" aria-pressed="false"><kbd>Q</kbd>聚焦</button>
   </div>
   <div id="hint"><span>WASD 移动</span><span>拖动或方向键环顾</span><span>F 手电</span><span>G 反弹光对比</span></div>
   <button id="nearAction" hidden></button><div id="crane" hidden><button id="pauseCrane">${pauseLabel}</button><button id="leaveCrane">${touch ? '返回' : 'Esc　返回'}</button></div><div id="notify" role="status"></div>
   <output id="meter" hidden></output>
 </div>
 <dialog id="guide">
  <div><small>RAMA　/　03</small><button id="grade" data-control="C">${touch ? '' : '<b>C</b>'}电影调色</button><button id="continueWalk">继续行走${touch ? '' : '　Esc'}</button></div>
  <h2>第三人称漫游</h2>
  <nav>${stations.map(([, name], i) => '<button data-stop="' + i + '"><b>0' + (i + 1) + '</b>' + name + '</button>').join('')}</nav>
  <p>${touch ? '左手推摇杆移动，推到外圈奔跑。右手拖动画面环顾，点右侧提示互动。在草坪仰望生活筒，或去喷泉边等候检修，停泵后沿桥听低鸣。' : 'WASD 行走，Shift 加速。拖动或用方向键环顾，V 切换远近过肩，Q 进入或退出聚焦。靠近玻璃门按 E 开关。站在中央公园入口的草坪上按 E 仰望生活筒。到喷泉边按 E 等候检修，水停后沿桥寻找低鸣。全景中用空格暂停，← → 回看或快进，Esc 回到原地。'}</p>
  <div id="lightSwitches">
    ${[
      ['F', '手电'],
      ['G', '反弹光'],
      ['R', '地面倒影'],
      ['L', '锁定曝光'],
      ['B', '记录仪镜头'],
      ['H', '画面信息'],
      ['P', '性能'],
      ['M', '声音'],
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
  const surface = $('filmback') as HTMLCanvasElement
  const renderer = new T.WebGLRenderer({ canvas: surface, powerPreference: 'high-performance' })
  renderer.info.autoReset = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  const camera = new T.PerspectiveCamera(72, 1, 0.039, 2600)
  camera.layers.enable(1)
  camera.layers.enable(2)
  launch.progress(16, '第三次唤醒', '载入光照贴图与空间探针')
  const ready = Promise.all([hallAssets(), parkMaps().ready])
  await launch.paint()
  const city = cylinder(paintAtlas())
  const [assets] = await ready
  launch.progress(50, '第三次唤醒', '准备公园与月季花径')
  await launch.paint()
  const park = garden(renderer, city, quality, true)
  const hall = buildHall(renderer, park.scene, quality, assets)
  const { actor, light, look, relax } = await parkActor(renderer, hall.room, hall.uniforms)
  launch.progress(80, '第三次唤醒', '准备过肩镜头')
  await launch.paint()
  const optics = recorderOptics(renderer, hall.transport.u, quality)
  const post = film(renderer, optics.finish)
  const budget = new RenderBudget(),
    timer = new GpuTimer(renderer.getContext() as WebGL2RenderingContext)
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
  }
  let muted = false,
    simulation = 0,
    stride = 0,
    moving = 0
  function size() {
    const [w, h] = dimensions(innerWidth, innerHeight, devicePixelRatio, quality)
    post.resize(w, h, budget.scale)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  size()
  window.addEventListener('resize', size)
  let time = 0,
    last = 0,
    hold = 0,
    sum = 0,
    frames = 0,
    slow = 0,
    gpuTime = 0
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
  const gates = { outer: true, inner: true, cockpit: true }
  const space = parkSpace(() => door)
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
    return Math.abs(pos.x) < 1.46 && pos.z >= 29.6 && pos.z <= 38.36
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
    stairs: () => stairAt(pos.x, pos.z),
    pace: (fast) => (stairAt(pos.x, pos.z) ? (fast ? 1.86 : 1.325) : fast ? runSpeed : walkSpeed),
    floor: (p) => floorAt(p.x, p.z),
    advance: (x, z, d) => advance(pos, x * d, z * d, gates, space.clearAt),
    action: (code) => (code === 'KeyQ' ? focusView() : activate()),
    escape() {
      if (focus.active()) focusView()
      else showGuide()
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
    fullscreen.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : enterLandscape())
    document.addEventListener('fullscreenchange', refresh)
    refresh()
  }
  function station(i: number) {
    place(stations[i][0])
    if (guide.open) guide.close()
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
      M: !muted,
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
    if (atStation(pos.x, pos.z)) return $('toRail').click()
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
      case 'KeyM':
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
    if (e.metaKey || e.altKey || e.ctrlKey || needsTurn()) return
    if (e.key.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Escape') {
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
  window.addEventListener(orientationEvent, () => {
    if (needsTurn()) stopAudio()
    else if (!guide.open && !muted) field?.resume()
    last = performance.now()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAudio()
  })
  window.addEventListener('focus', () => {
    if (!muted && !guide.open && !needsTurn()) field?.resume()
  })
  surface.addEventListener('pointerdown', () => {
    if (!muted) enableAudio()
  })
  function render(dt: number) {
    time += dt
    const sim = crane.paused ? 0 : dt * focus.tick(dt)
    check.tick(sim)
    simulation += sim
    input.input(dt)
    const x0 = pos.x,
      z0 = pos.z
    input.move(sim)
    relax()
    input.animate(sim)
    const watching = crane.playing
    if (watching) {
      crane.tick(dt)
      if (!crane.playing) endCrane()
    } else input.cameraStep(dt, focus.amount)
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
      const grass = p.x < 45 && p.y > 0.09
      const gain = speed > 2 ? 0.136 : 0.087
      sound.play(0.156, gain, grass ? 275 : 204, 83)
      sound.play(grass ? 0.214 : 0.086, gain * 0.44, grass ? 3795 : 1445, 452, 0.031)
      if (p.x > 170 && p.x < 194 && Math.abs(p.z - hallZ) < 10)
        sound.play(0.386, gain * 0.19, 803, 230, 0.086)
    }
    look(camera, dt, watching)
    light(camera)
    park.update(simulation, camera, '', 1, gi, hall.transport.u, check.pressure, post.height)
    door = hall.update(camera, simulation, dt, opening, flash && !watching, gi, reflections)
    const x = pos.x
    const place = atStation(pos.x, pos.z)
      ? '城轨 A 口'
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
                : '中央公园'
    if ($('filmWhere').textContent !== place) $('filmWhere').textContent = place
    const boardingPoint = pos.x > 45 ? 'lake' : 'park'
    if ($('toRail').dataset.stop !== boardingPoint) {
      $('toRail').dataset.stop = boardingPoint
      ;($('toRail') as HTMLAnchorElement).href = linkTo('/rama?view=rail&stop=' + boardingPoint)
    }
    if (hold > 0 && (hold -= dt) <= 0) $('notify').textContent = ''
    help.hidden = time > 7
    const action = atStation(pos.x, pos.z)
      ? 'E　进入中央公园站'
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
    optics.u.lens.value = steady
      ? 0
      : watching
        ? 1 - T.MathUtils.smootherstep(camera.position.y, 1.44, 7.8)
        : 1
    post.draw(park.scene, camera, time)
  }
  function frame(now: number) {
    const elapsed = now - last
    last = now
    if (needsTurn() || document.hidden || guide.open) return
    const timing = timer.read()
    if (timing) gpuTime = timing.ms
    if (budget.add(elapsed, timing?.ms, true)) size()
    renderer.info.reset()
    timer.begin('record')
    render(Math.min(elapsed * 0.001, 0.08))
    timer.end()
    if (elapsed < 500) {
      sum += elapsed
      frames++
      if (elapsed > 20) slow++
    }
    if (sum >= 900) {
      const r = renderer.info.render
      meter.textContent =
        ((1000 * frames) / sum).toFixed(1) +
        ' fps   ' +
        r.calls +
        ' calls   ' +
        r.triangles.toLocaleString() +
        ' tris\n' +
        post.width +
        ' × ' +
        post.height +
        '    ' +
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
        frames +
        ' 帧 >20ms' +
        (gpuTime ? '    GPU ' + gpuTime.toFixed(1) + 'ms' : '')
      sum = frames = slow = 0
    }
  }
  // Exercise the shadow projection, the RSM gather and the alternate
  // lighting programs behind the loading curtain before control is live.
  launch.progress(89, '第三次唤醒', '校准手电与反射')
  await launch.paint()
  place(here)
  flash = true
  render(0)
  flash = false
  optics.u.first.value = 1
  render(0)
  launch.progress(96, '第三次唤醒', '完成首帧')
  await launch.paint()
  input.enable(true)
  if (params.get('reveal') === '1' && atLawn()) reveal()
  last = performance.now()
  renderer.setAnimationLoop(frame)
}
