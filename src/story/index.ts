import { needsTurn, orientationEvent, touchGame } from '../scene/phone'
import * as T from 'three'
import { thirdPerson } from '../scene/thirdPerson'
import { focusClock } from '../scene/focusClock'
import { cinematic } from '../scene/cinematic'
import { SceneSlot } from '../scene/residency'
import { releaseOwned } from '../scene/resources'
import { advance, walkSpeed, runSpeed, type Clearances } from '../models/ferry/layout'
import { caseAudio } from '../caseAudio'
import { launch } from '../scene/launch'
import { linkTo, pageURL, replacePage } from '../scene/paths'
import { loadSurfaces, vec } from '../opening/fabric'
import { film, reflections } from '../opening/film'
import { dimensions, readQuality, isQuality } from '../quality'
import { GpuTimer, RenderBudget } from '../renderBudget'
import { cylinder } from '../rama/hull'
import { paintAtlas } from '../rama/atlas'
import { garden } from '../rama/garden'
import { parkMaps } from '../rama/ground'
import { focusRim } from '../models/ferry/caseEffects'
import { crew, reserveRack } from './crew'
import {
  chapterOf,
  chapters,
  labels,
  milestones,
  script,
  validPath,
  destinations,
  type Room,
} from './script'
import { deckSpace, anchors, stairs, spiral, curve } from './floor'
import { setPiece, type Stage } from './sets'
import { timeline, takes } from './rehearsal'
import { hallAngles, lens, shotDuration, shots } from './shots'
import { el, layout } from './ui'

const subject: Record<string, number> = {
  ticket: 1.9,
  ration: 1.21,
  friend: 2.1,
  heat: 1.08,
  drink: 0.94,
  bag: 1.24,
  paper: 0.74,
  candies: 0.31,
  patrol: 2.33,
  pulse: 2.1,
  take: 2.37,
  log: 1.2,
  socket: 1.06,
  roses: 20,
  name: 0.68,
}
const saveKey = 'gm-story-v1'
function readSave() {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(saveKey) ?? 'null')
    if (validPath(data)) return data
  } catch {}
}
export async function playStory() {
  const canvas = layout()
  const game = el('story')
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  const camera = new T.PerspectiveCamera(62, innerWidth / innerHeight, 0.048, 1400)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.info.autoReset = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const post = film(renderer),
    world = new T.Scene()
  world.background = new T.Color(0x010611)
  const ambient = new T.HemisphereLight(0xe0edff, 0x8093a4, 1.25)
  const sun = new T.DirectionalLight(0xffe4c0, 2.2)
  sun.position.set(-4, 10, 5)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 12, bottom: -12, near: 0.2, far: 35 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.00028
  sun.shadow.normalBias = 0.009
  world.add(ambient, sun)
  launch.progress(15, '工程部 B 组', '准备人物和检修材料')
  await launch.paint()
  const [cast] = await Promise.all([crew(world), loadSurfaces()])
  launch.progress(55, '工业一号舰', '准备反射和照明')
  await launch.paint()
  world.environment = reflections(renderer)
  world.environmentIntensity = 0.51
  const budget = new RenderBudget()
  const gpu = new GpuTimer(renderer.getContext() as WebGL2RenderingContext)
  let lastGpu=0
  let quality = readQuality()
  function resize() {
    const [w, h] = dimensions(innerWidth, innerHeight, devicePixelRatio, quality)
    post.resize(w,h,budget.scale)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  window.addEventListener('resize', () => {
    resize()
    input.wake()
  })
  el<HTMLSelectElement>('tier').onchange = (e) => {
    const v = (e.target as HTMLSelectElement).value
    if (isQuality(v)) {
      quality = v
      budget.reset()
      resize()
    }
  }
  resize()
  const audio = caseAudio()
  let muted = false,
    quiet = 0,
    foot = 0
  const arm = (e: Event) => {
    if (!muted && !(e instanceof KeyboardEvent && e.repeat)) audio.enable()
  }
  window.addEventListener('pointerdown', arm, { passive: true })
  window.addEventListener('keydown', arm, true)
  el('muteStory').onclick = () => {
    muted = !muted
    if (muted) audio.stop()
    else audio.enable()
    el('muteStory').textContent = muted ? '声音　关' : '声音　开'
  }
  const params = pageURL().searchParams
  if (touchGame()) el('skip').textContent = '下一句'
  const selected = chapters[Number(params.get('chapter')) - 1]
  let preview = !!selected
  let path = selected ? [selected[1]] : (readSave() ?? ['arrival'])
  const has = (id: string) => path.includes(id)
  const learned = new Set<string>()
  try {
    const previous = JSON.parse(localStorage.getItem(saveKey + '-seen') ?? '[]')
    if (Array.isArray(previous))
      for (const name of previous) if (Object.hasOwn(milestones, name)) learned.add(name)
  } catch {}
  const stage: Stage = { id: '', shot: '', t: 0, u: 0, elapsed: 0, has }
  let clock = timeline([])
  let beat = script(path),
    room: Room | undefined
  let line = 0,
    elapsed = 0,
    paused = false,
    ended = false,
    changing = false,
    chapterTime = 0
  let cue: ReturnType<typeof cinematic> | undefined
  let scope = deckSpace(beat.room)
  const sets = new Map<Room, SceneSlot<ReturnType<typeof setPiece>>>()
  let park: ReturnType<typeof garden> | undefined
  let hall:ReturnType<typeof import('../rama/hall').buildHall>|undefined
  let lensFX:Awaited<ReturnType<typeof import('../lighting/optics').recorderOptics>>|undefined
  let priorAngle=''
  let current: ReturnType<typeof setPiece> | undefined
  const focus = focusClock()
  const gates: Clearances = { outer: true, inner: true, cockpit: true }
  const actor = cast.hero.rig,
    p = actor.root.position
  const highlights = [0, 1].map(() => {
    const obj = focusRim(1, 1, 1)
    obj.material.uniforms.colour.value.set(0xffba53)
    world.add(obj)
    return obj
  })
  const sizes: Record<string, [number, number, number]> = {
    glass: [1.014, 0.724, 0.32],
    call: [0.81, 0.49, 0.29],
    thermal: [1.18, 0.71, 0.32],
    slot: [1.18, 0.71, 0.32],
    meal: [1.85, 0.18, 1.86],
    bag: [0.6, 0.65, 0.4],
    archive: [1, 0.58, 0.28],
    socket: [1, 0.58, 0.28],
    locker: [2.25, 2.45, 0.42],
  }
  let rack: T.Group | undefined, loadingRack: Promise<void> | undefined
  let nearest = ''
  const walkLens = camera.clone()
  const up = vec(0, 1, 0)
  const bottom = spiral(stairs.bottomZ)
  function aim(dt: number) {
    input.cameraStep(dt, focus.amount)
    camera.position.copy(walkLens.position)
    camera.quaternion.copy(walkLens.quaternion)
    if (room === 'coil') {
      const local = spiral(p.z)
      curve(camera.position, local)
      camera.rotateOnWorldAxis(up, local.yaw)
    }
    camera.fov = walkLens.fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  const input = thirdPerson(walkLens, actor, canvas, {
    space: {
      floorAt: (...args) => scope.floorAt(args[0], args[1]),
      clearAt: (...args) => scope.clearAt(...args),
    },
    gates: () => gates,
    stairs: () => (room === 'coil' ? stairs : undefined),
    pace: (fast) => (room === 'coil' ? (fast ? 1.72 : 1.17) : fast ? runSpeed : walkSpeed),
    advance: (x, z, d) => advance(p, x * d, z * d, gates, scope.clearAt),
    floor: (pos) => scope.floorAt(pos.x, pos.z),
    action(code) {
      if (code === 'KeyQ') {
        focus.toggle()
        el('activateFocus').setAttribute('aria-pressed', String(focus.active()))
        if (!muted) audio.play(0.25, 0.05, focus.active() ? 400 : 1900, focus.active() ? 1900 : 400)
      } else if (nearest) go(nearest)
    },
    escape() {
      if (focus.active()) {
        focus.toggle()
        el('activateFocus').setAttribute('aria-pressed', 'false')
      } else menu()
      return true
    },
  })
  const pins: { button: HTMLButtonElement; point: T.Vector3; dest: string }[] = []
  const projected = vec()
  function drawPins() {
    nearest = ''
    let best = Infinity
    for (const [i, { button, point, dest }] of pins.entries()) {
      const h = highlights[i]
      h.visible = focus.amount > 0
      h.material.uniforms.intensity.value = focus.amount
      const dist =
        room === 'coil'
          ? Math.hypot(anchors.locker[0] - p.x, anchors.locker[2] - p.z)
          : Math.hypot(point.x - p.x, point.z - p.z)
      projected.copy(point).project(camera)
      const visible =
        projected.z < 1 && projected.z > 0 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1
      const near = dist <= 2.36 && Math.abs(point.y - p.y) < 2.35
      const rank = dist + Math.abs(projected.x) * 0.8 + (visible ? 0 : 3)
      if (near && rank < best) {
        nearest = dest
        best = rank
      }
      button.hidden = !visible && !near && !focus.active()
      let x = visible ? 0.5 + 0.5 * projected.x : point.x > p.x ? 0.88 : 0.12
      const center = x
      if (x > 0.32 && x < 0.51 && (near || focus.active())) x = 0.31
      button.style.setProperty('--trace', Math.max(0, (center - x) * innerWidth) + 'px')
      button.style.left = T.MathUtils.clamp(x * innerWidth, 118, innerWidth - 118) + 'px'
      button.style.top =
        T.MathUtils.clamp(
          (visible ? 0.5 - 0.5 * projected.y : 0.62) * innerHeight,
          136,
          innerHeight - 94,
        ) + 'px'
      button.classList.toggle('edge', !visible)
    }
    for (const { button, dest } of pins) {
      const active = dest === nearest
      button.classList.toggle('ready', active)
      button.disabled = !active
      button.querySelector('b')!.hidden = !active && !focus.active()
    }
  }
  function walk() {
    game.dataset.mode = 'walk'
    el('room').textContent = labels[beat.room]
    el('objective').textContent = beat.task!
    pins.length = 0
    el('pins').replaceChildren()
    for (const [label, dest, target] of beat.exits!) {
      const button = document.createElement('button')
      button.className = 'pin'
      button.innerHTML = '<b><kbd>E</kbd>' + label + '</b>'
      button.onclick = () => {
        if (dest === nearest) go(dest)
      }
      el('pins').append(button)
      const h = highlights[pins.length]
      h.scale.set(...sizes[target!])
      h.position.set(...anchors[target!])
      h.position.z +=
        target === 'meal' ? -0.87 : target === 'locker' ? 0.5 : target === 'bag' ? 0 : -0.097
      if (target === 'bag') h.position.y += 0.23
      const point = vec(...anchors[target!])
      h.rotation.y = 0
      if (target === 'locker') {
        curve(point, bottom)
        curve(h.position, bottom)
        h.rotation.y = bottom.yaw
      }
      pins.push({ button, dest, point })
    }
    cast.place(beat.room, '')
    input.take()
    aim(0)
    drawPins()
  }
  function refreshCue() {
    if (!cue) return
    const total = beat.qte?.[2] ?? beat.timed
    if (total) {
      const ratio = Math.max(0, 1 - cue.elapsed / total)
      if (beat.qte) el('timing').querySelector('circle')!.style.strokeDashoffset = String(1 - ratio)
      else el('interval').firstElementChild!.setAttribute('style', 'transform:scaleX(' + ratio + ')')
    }
    for (const [i, b] of Array.from(el('choices').children).entries())
      b.setAttribute('aria-pressed', String(cue.selected === i))
  }
  function resolveShot() {
    el('captions').hidden = true
    if (beat.exits?.some((x) => x[2])) return walk()
    if (!beat.qte && !beat.exits) {
      if (beat.next) return go(beat.next)
      ended = true
      return menu()
    }
    const q = beat.qte
    el('choices').replaceChildren()
    cue = cinematic(
      q
        ? { kind: 'qte', code: 'Key' + q[0], seconds: q[2] }
        : { kind: 'choice', options: beat.exits!.map((x) => x[0]) },
      (result) => {
        if (result.kind === 'qte') go(q![result.hit ? 3 : 4])
        else if (result.kind === 'choice') go(beat.exits![result.index][1])
      },
    )
    if (q) {
      game.dataset.mode = 'qte'
      el('timing').querySelector('kbd')!.textContent = touchGame() ? '点按' : q[0]
      el('timing').querySelector('strong')!.textContent = q[1]
      el('timing').onclick = () => cue?.input.handle('Key' + q[0])
      if (!muted) audio.play(0.18, 0.16, 620, 1590)
    } else {
      game.dataset.mode = 'choice'
      el('question').textContent = beat.task!
      el('interval').hidden = !beat.timed
      beat.exits!.forEach(([label], i) => {
        const b = document.createElement('button')
        b.textContent = label
        b.onclick = () => cue?.choose(i)
        el('choices').append(b)
      })
    }
    refreshCue()
  }
  function showLine() {
    const l = beat.lines?.[line]
    if (!l) {
      stage.u = 1
      return resolveShot()
    }
    elapsed = 0
    if (stage.shot !== l[0]) stage.u = 0
    stage.shot = l[0]
    game.dataset.mode = 'cut'
    el('speaker').textContent = l[1]
    el('dialogue').textContent = l[2]
    el('captions').hidden = !l[2]
    cast.place(beat.room, l[0])
    if (!muted && stage.shot === 'express') {
      audio.play(1.21, 0.053, 211, 74)
      audio.play(1.16, 0.047, 1850, 192, 0.76)
    }
    if (!muted && stage.shot === 'dial') audio.play(1.23, 0.046, 1220, 2920)
    if (!muted && stage.shot === 'crown') audio.play(1.17, 0.061, 387, 138)
    if (!muted && stage.shot === 'ration') {
      audio.play(0.64, 0.095, 620, 224, 0.2)
      audio.play(0.125, 0.18, 1400, 920, 1.56)
    }
    if (!muted && ['系统', '终端', '检修板', '防护服'].includes(l[1])) audio.play(0.16, 0.073, 1240, 1560)
  }
  function skip() {
    if (!paused && !changing && game.dataset.mode === 'cut') {
      stage.elapsed = clock.offsets[line + 1]
      line++
      showLine()
    }
  }
  el('skip').onclick = skip
  const direction = {
    handle(code: string) {
      if (code === 'Escape') return menu()
      if (cue) {
        cue.input.handle(code)
        refreshCue()
      } else if (code === 'Enter' || code === 'Space') skip()
    },
  }
  // The garden builds instanced meshes from the decoded grove. This also
  // runs for cold chapter entry, a rewind and direct storyboard links.
  async function prepareRoom(next: Room) {
    if (next !== 'office' || park) return
    await parkMaps().ready
    park ??= garden(renderer, cylinder(paintAtlas()), quality, params.has('review'))
  }
  function setRoom(next: Room) {
    if (room === next) return
    if (room && !params.has('review')) {
      gpu.reset()
      lastGpu=0
      const reduced=budget.scale<1
      budget.reset()
      if(reduced)resize()
    }
    sum = count = 0
    intervals.length = 0
    if (current) current.root.visible = false
    if (room) sets.get(room)?.release()
    room = next
    el('meter').textContent = ''
    scope = deckSpace(next)

    renderer.shadowMap.autoUpdate = next !== 'office'
    if (next === 'office') {
      current = undefined
      return
    }
    if (!sets.has(next))
      sets.set(
        next,
        new SceneSlot(
          () => setPiece(next, renderer),
          (set) => releaseOwned(set.root),
        ),
      )
    current = sets.get(next)!.require()
    current.root.visible = true
    world.add(current.root)
    const home = room === 'home'
    sun.color.set(home ? 0xffe0b9 : room === 'window' ? 0x85c7ff : 0xffe3bf)
    sun.intensity = home ? 0.74 : room === 'window' ? 1.05 : 1.66
    ambient.intensity = home ? 0.8 : room === 'window' ? 0.56 : 1.01
    world.fog = room === 'window' ? null : new T.FogExp2(0x213751, 0.0064)
    p.set(0, 0, scope.start)
    input.reset(0, next === 'coil' ? 0.23 : next === 'window' ? -0.21 : 0)
    if (next === 'coil') void prepareRack()
  }
  function prepareRack() {
    return (loadingRack ??= reserveRack()
      .then((model) => {
        const mount = new T.Group()
        mount.position.set(bottom.x, 0, bottom.z)
        mount.rotation.y = bottom.yaw
        mount.add(model)
        world.add(mount)
        // Never decode a suit, compile its material or upload the atlas within
        // the timed cue. Same tone mapping, lights and render target as playback.
        if (room === 'coil') {
          const warm = camera.clone()
          warm.position.set(0, -3.42, -6.5)
          warm.lookAt(0, -3.46, -9.5)
          curve(warm.position, bottom)
          warm.rotateOnWorldAxis(up, bottom.yaw)
          model.visible = true
          const target = new T.WebGLRenderTarget(64, 40, {
            type: renderer.extensions.has('EXT_color_buffer_float')
              ? T.HalfFloatType
              : T.UnsignedByteType,
          })
          try {
            renderer.setRenderTarget(target)
            renderer.render(world, warm)
          } finally {
            renderer.setRenderTarget(null)
            target.dispose()
            model.visible = false
          }
        }
        rack = model
      })
      .catch((error) => {
        console.error(error)
        loadingRack = undefined
        el('objective').textContent = touchGame() ? '装备读取中断，点互动重试' : '装备读取中断，按 E 重试'
      }))
  }
  function enter() {
    beat = script(path)
    clock = timeline(beat.lines ?? [])
    stage.id = path[path.length - 1]
    stage.shot = ''
    stage.elapsed = 0
    stage.u = 0
    nearest = ''
    cue = undefined
    line = 0
    elapsed = 0
    for (const h of highlights) h.visible = false
    focus.reset()
    el('activateFocus').setAttribute('aria-pressed', 'false')
    const chapter = chapterOf(path)
    const title = chapters[chapter]
    const heading = stage.id === title[1]
    chapterTime = heading ? 3.8 : 0
    el('serial').textContent = 'CHAPTER  0' + (chapter + 1) + '　 /　' + labels[beat.room]
    el('chapter').textContent = title[0]
    el('sceneTitle').style.opacity = heading ? '1' : '0'
    setRoom(beat.room)
    input.take(direction)
    showLine()
    if (milestones[stage.id]) {
      learned.add(stage.id)
      try {
        localStorage.setItem(saveKey + '-seen', JSON.stringify([...learned]))
      } catch {}
    }
    if (!preview) {
      try {
        localStorage.setItem(saveKey, JSON.stringify(path))
        el('saveStatus').textContent = '已自动保存至本机'
      } catch {
        el('saveStatus').textContent = '浏览器未允许保存，进度仅在本次有效'
      }
    } else el('saveStatus').textContent = '分章试演不会覆盖主线存档'
  }
  function go(id: string) {
    if (paused || changing || !destinations(beat).includes(id)) return
    if (id === 'locker' && !rack) {
      el('objective').textContent = '装备准备中，请稍候'
      prepareRack().then(() => {
        if (rack && nearest === id) go(id)
      })
      return
    }
    if (!muted) {
      if (['lift', 'steady', 'connect', 'cut', 'quick', 'locker', 'override', 'pending'].includes(id))
        audio.catchSound()
      if (['late', 'trip', 'drift'].includes(id)) audio.play(0.56, 0.33, 311, 69)
      if (['suits', 'meeting', 'repair'].includes(id)) audio.play(1.12, 0.087, 2920, 470)
    }
    path.push(id)
    const destination = script(path).room
    if (destination === room) return enter()
    changing = true
    input.take(direction)
    el('curtain').style.opacity = '1'
    Promise.all([prepareRoom(destination), new Promise(resolve => setTimeout(resolve, 390))]).then(() => {
      enter()
      tick(0)
      el('curtain').style.opacity = '0'
      changing = false
      last = performance.now()
    }).catch(launch.fail)
  }
  function menu() {
    if (changing) return
    paused = true
    input.enable(false)
    audio.stop()
    el('pauseMenu').hidden = false
    let previousLine = path.length - 1
    while (previousLine > 0 && !script(path.slice(0, previousLine + 1)).lines?.length) previousLine--
    const reviewId = path[previousLine] ?? 'arrival'
    const link = el<HTMLAnchorElement>('openReview')
    link.href = linkTo('/story?review=' + reviewId)
    link.onclick = () => {
      const lines = script(path.slice(0, previousLine + 1)).lines
      const match = [...takes()].find(
        ([, take]) =>
          take.path.at(-1) === reviewId && JSON.stringify(take.lines) === JSON.stringify(lines),
      )
      if (match) link.href = linkTo('/story?review=' + match[0])
    }
    el('menuHeading').textContent = ended ? '未完待续' : '航程暂停'
    const ending = ['passed', 'held', 'reported'].find(has)
    el('ending').textContent = ending ? milestones[ending] : ''
    el('ending').hidden = !ending
    el('restartAll').hidden = path.length === 1 && !preview
    el('continue').hidden = ended
    el('loadSave').hidden = !preview || !readSave()
    el('chapters')
      .querySelectorAll('button')
      .forEach((b, i) => b.setAttribute('aria-current', String(i === chapterOf(path))))
    const log = el('branches')
    log.replaceChildren()
    path.forEach((id, i) => {
      if (!milestones[id] || i === 0) return
      const prefix = path.slice(0, i)
      const row = document.createElement('div')
      const from = script(prefix)
      const forks = from.qte || from.timed || from.exits?.every((l) => !l[2]) ? destinations(from) : [id]
      for (const target of forks) {
        if (!milestones[target]) continue
        const b = document.createElement('button')
        b.textContent = learned.has(target) || target === id ? milestones[target] : '未探索'
        b.setAttribute('aria-current', String(id === target))
        b.onclick = () => resume(prefix)
        row.append(b)
      }
      log.append(row)
    })
    el('branchTitle').hidden = log.childElementCount === 0
    log.scrollTop = log.scrollHeight
  }
  async function resume(next?: string[]) {
    if (changing || (ended && !next)) return
    if (next) {
      changing = true
      el('pauseMenu').inert = true
      try {
        await prepareRoom(script(next).room)
      } catch (error) {
        launch.fail(error)
        return
      } finally {
        el('pauseMenu').inert = false
        changing = false
      }
    }
    paused = ended = false
    el('pauseMenu').hidden = true
    input.enable(true)
    if (next) {
      replacePage(preview ? '/story?chapter=' + (chapterOf([next[0]]) + 1) : '/story')
      if (current) current.root.visible = false
      if (room) sets.get(room)?.release()
      path = next
      room = undefined
      enter()
    } else if (game.dataset.mode !== 'walk') input.take(direction)
    input.wake()
    canvas.focus()
    last = performance.now()
  }
  window.addEventListener(orientationEvent, () => {
    if (needsTurn()) audio.stop()
    input.wake()
  })
  el('pauseStory').onclick = menu
  el('continue').onclick = () => resume()
  el('loadSave').onclick = () => {
    const save = readSave()
    if (save) {
      preview = false
      resume(save)
    }
  }
  el('restartAll').onclick = () => {
    preview = false
    resume(['arrival'])
  }
  el('restart').onclick = () => resume(path.slice(0, path.lastIndexOf(chapters[chapterOf(path)][1]) + 1))
  el('chapters')
    .querySelectorAll('button')
    .forEach(
      (b, i) =>
        (b.onclick = () => {
          preview = true
          resume([chapters[i][1]])
        }),
    )
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return
    if (e.code === 'KeyP') el('meter').hidden = !el('meter').hidden
    if (e.code === 'Escape' && paused) resume()
  })
  let last = performance.now(),
    sum = 0,
    count = 0
  const intervals: number[] = []
  function tick(dt: number) {
    const scale = focus.tick(dt),
      sim = dt * scale
    stage.t += sim
    stage.elapsed += sim
    input.input(dt)
    if (chapterTime > 0) {
      chapterTime -= dt
      if (chapterTime <= 0) el('sceneTitle').style.opacity = '0'
    }
    if (game.dataset.mode === 'walk') {
      const x = p.x,
        z = p.z
      if (room === 'coil') {
        cast.hero.bend(false)
        scope.track(cast.partner.base.position.z)
      }
      input.move(sim)
      input.animate(sim)
      aim(dt)
      drawPins()
      foot += Math.hypot(p.x - x, p.z - z)
      if (foot > 0.72) {
        foot = 0
        if (!muted) audio.play(0.154, 0.135, 369, 89)
      }
    } else {
      if (cue) {
        cue.input.tick?.(dt)
        if (cue && beat.timed && cue.elapsed >= beat.timed && beat.next) go(beat.next)
        refreshCue()
      } else {
        const length = shotDuration(beat.lines![line])
        elapsed += dt
        stage.u = clock.sample(clock.offsets[line] + elapsed).u
        if (elapsed >= length) {
          line++
          showLine()
        }
      }
      if (changing || paused) return
      if (stage.shot && game.dataset.mode !== 'walk') lens(camera, stage)
      if (actor.root.visible) actor.update(sim, 0)
    }
    if (!muted && room === 'fault' && !has('cut') && !has('trip')) {
      quiet -= sim
      if (quiet <= 0) {
        audio.play(0.56, 0.135, 1190, 220)
        quiet = 0.686
      }
    }
    draw(sim)
  }
  function draw(sim: number, angle = stage.shot) {
    if (rack) {
      rack.visible = room === 'coil' && stage.shot === 'take'
      rack.position.z = stage.id === 'locker' ? 0 : T.MathUtils.smoothstep(stage.u, 0, 0.67) * 0.65
    }
    cast.idle(sim, stage, room === 'coil')
    stage.near =
      stage.id === 'gallery'
        ? 1 -
          T.MathUtils.smoothstep(Math.hypot(p.x - anchors.glass[0], p.z - anchors.glass[2]), 2.88, 5.26)
        : 0
    current?.update?.(stage)
    post.lens.scan = focus.amount
    post.lens.daylight = room === 'office' ? 1 : 0
    post.lens.exposure = room === 'office' && angle !== 'express' ? 0.85 : 1

    post.lens.focus = subject[angle] ?? 3
    post.lens.dof = subject[angle] && game.dataset.mode!=='walk' ? 1.52 : 0
    renderer.info.reset()
    post.output()
    if (room === 'office' && park) {
      const inside=Object.hasOwn(hallAngles,angle)
      park.update(
        stage.elapsed,
        camera,
        stage.id,
        stage.shot === 'express' || stage.shot === 'crown' ? stage.u : 1,
      )
      if(hall&&lensFX){
        camera.layers.enable(1)
        hall.update(camera,stage.elapsed,sim,false,false,true,inside)
        if(inside){
          lensFX.u.first.value=Number(!sim||priorAngle!==angle)
          lensFX.u.lens.value=0
          lensFX.u.roomGain.value=1
          post.output(lensFX.finish)
        }
      }
      priorAngle=angle
      post.draw(park.scene, camera, stage.t)
      camera.layers.disable(1)
    } else post.draw(world, camera, stage.t)
  }
  function frame(now: number) {
    const ms = Math.max(0, now - last)
    last = now
    if (needsTurn() || document.hidden || paused || changing) return
    if (
      game.dataset.mode === 'walk' &&
      !input.awake &&
      !focus.changing() &&
      room !== 'fault' &&
      !(stage.near && stage.near > 0.01) &&
      el('meter').hidden
    )
      return
    const sample=gpu.read()
    if(sample)lastGpu=sample.ms
    if (budget.add(ms, sample?.ms, true)) resize()
    gpu.begin(room??'story')
    tick(Math.min(0.08, ms / 1000))
    gpu.end()
    sum += ms
    count++
    intervals.push(ms)
    if (sum >= 750) {
      const r = renderer.info.render
      intervals.sort((a, b) => a - b)
      const p95 = intervals[Math.ceil(intervals.length * 0.95) - 1]
      intervals.length = 0
      el('meter').textContent =
        labels[beat.room] +
        '   ' +
        ((1000 * count) / sum).toFixed(1) +
        ' fps    P95 ' +
        p95.toFixed(1) +
        ' ms\n' +
        r.calls +
        ' calls    ' +
        r.triangles.toLocaleString() +
        ' tris\n' +
        post.width +
        ' × ' +
        post.height + '  ' + Math.round(100*budget.scale)+'%'+(lastGpu?'  GPU '+lastGpu.toFixed(1)+' ms':'')
      sum = count = 0
    }
  }
  if (params.has('review')) {
    const { review } = await import('./review')
    document.title = '分镜试演 · 星际谜案'
    launch.progress(80, '分镜试演', '准备独立试演场景')
    await launch.paint()
    return review(
      params.get('review')!,
      async (nextPath, nextRoom) => {
        await prepareRoom(nextRoom)
        path = nextPath
        stage.id = path[path.length - 1]
        setRoom(nextRoom)
        if (nextRoom === 'office'&&park&&!hall){
          const [entry,fx]=await Promise.all([import('../rama/hall'),import('../lighting/optics')])
          hall=entry.buildHall(renderer,park.scene,quality,await entry.hallAssets())
          lensFX=await fx.recorderOptics(renderer,hall.transport.u,quality,false)
        }
        if (nextRoom === 'coil') await prepareRack()
      },
      (shot, angle, time, u, dt, pan) => {
        Object.assign(stage, { shot, elapsed: time, t: time, u })
        cast.place(room!, shot)
        actor.update(dt, 0)
        lens(camera, stage, angle, pan)
        draw(dt, angle)
      },
      (width, height) => {
        if (!width || !height) return
        post.resize(...(dimensions(width, height, devicePixelRatio, quality) as [number, number]))
        camera.aspect = width / height
      },
    )
  }
  // Local contact sheets sample the actual cameras, sets and animation code.
  if (import.meta.env.DEV && params.has('frames')) {
    const names = params
      .get('frames')!
      .split(',')
      .filter((n) => Object.hasOwn(shots, n))
      .slice(0, 9)
    const grid = document.createElement('canvas'),
      ctx = grid.getContext('2d')!
    const w = 426,
      h = 238
    grid.width = w * 3
    grid.height = h * Math.ceil(names.length / 3)
    grid.style.cssText = 'width:100%;height:auto'
    grid.setAttribute('aria-label', '分镜对照')
    camera.aspect = w / h
    post.resize(w, h)
    for (const b of takes().values()) {
      const chain = b.path,
        id = chain[chain.length - 1]
      for (const [shot] of b.lines) {
        const i = names.indexOf(shot)
        if (i < 0) continue
        names[i] = ''
        await prepareRoom(b.room)
        setRoom(b.room)
        if (shot === 'take') await prepareRack()
        path = chain
        Object.assign(stage, { id, shot, u: 0.64, elapsed: 2, t: 3 })
        cast.place(b.room, shot)
        actor.update(0, 0)
        lens(camera, stage)
        draw(0.02)
        const x = (i % 3) * w,
          y = Math.floor(i / 3) * h
        ctx.drawImage(canvas, x, y, w, h)
        ctx.fillStyle = '#000a'
        ctx.fillRect(x, y, 88, 20)
        ctx.fillStyle = '#fff'
        ctx.font = '14px monospace'
        ctx.fillText(shot, x + 3, y + 15)
      }
    }
    game.replaceWith(grid)
    return
  }
  launch.progress(75, '新千年游牧', '装配场景')
  await launch.paint()
  await prepareRoom(beat.room)
  input.enable(true)
  enter()
  if (room === 'coil') await prepareRack()
  launch.progress(90, '新千年游牧', '准备首帧')
  await launch.paint()
  tick(0)
  last = performance.now()
  renderer.setAnimationLoop(frame)
}
