import * as T from 'three'
import { launch } from '../scene/launch'
import { pageURL, linkTo, replacePage } from '../scene/paths'
import { paintAtlas } from './atlas'
import { cylinder } from './hull'
import { readQuality } from '../quality'
import { createSceneRenderer } from '../rendering/film'
import { parkMaps } from './ground'
import { garden, islandSection } from './garden'
import { districts, mapUV, point, radius, mainView } from './plan'
import { linkFor, nearestService, ringLines, ringLength, type Line } from './rail/network'
import { districtStops, standby } from './rail/grid'
import { ringInspector } from './rail/inspect'
import { sunControl } from './sunControl'
import type { V } from '../models/parts'
import '../story/story.css'
import './rama.css'

type View = { name: string; eye: V; target: V; fov: number }
const views: Record<string, View> = {
  city: { name: '生活筒', eye: [5340, 10500, -6850], target: [-5380, 3120, -27400], fov: 65 },
  park: { name: '中央公园', eye: [...mainView.eye], target: [...mainView.target], fov: mainView.fov },
  lake: { name: '调蓄湖', eye: [98, 83, 81], target: [178, 2, -28], fov: 44 },
  rose: { name: '月季园', eye: [139, 1.48, -29.67], target: [178, 4.2, -28], fov: 50 },
  office: { name: '议政厅', eye: [-50.05, 17.74, -27.35], target: [0, 6.5, -28], fov: 45 },
  section: { name: '湖心备选', eye: [8, 16, 88], target: [0, -6, -6], fov: 40 },
  verge: { name: '先贤墓园', eye: [1.63, 0.836, 29.47], target: [1.85, 0.72, 27.92], fov: 47 },
  tower: { name: '政务双塔', eye: [24, 83, -82], target: [124, 84, -245], fov: 46 },
}
const $ = (id: string) => document.getElementById(id)!
export async function startRama() {
  const view = pageURL().searchParams.get('view')
  if (view === 'walk' || view === 'rail') return (await import('./record')).recording()
  document.title = '罗摩号 · 生活筒 ｜ 星际谜案'
  document.body.insertAdjacentHTML(
    'beforeend',
    `<main id="rama">
    <canvas id="ramaScene" aria-label="罗摩号内部。拖动观察，滚轮调整视场"></canvas>
    <div id="overlay">
      <header><small>01 &nbsp; / &nbsp; RAMA</small><h1>罗摩号<span></span></h1></header>
      <div id="ringLens" hidden>
        <select aria-label="环线全景"><option value="">环线全景</option>
          ${ringLines.map((l) => '<option value="' + l.id + '">' + l.id + '　环线</option>').join('')}
        </select>
        <span title="彩色线标注实际轨道，光点表示演示列车"></span><button type="button" hidden></button><output></output>
      </div>
      <div id="navRama">
        <a id="lift" hidden href="${linkTo('/rama?view=walk&start=park&reveal=1')}">仰望生活筒 <kbd>T</kbd></a>
        <a id="visit" href="${linkTo('/rama?view=walk')}">第三人称漫游 ↗</a>
        <a id="metro" href="${linkTo('/rama?view=rail')}">城内轨道</a>
        <a href="${linkTo('/story')}">进入剧情 ↗</a>
        <button id="chart">全城展开图 <kbd>M</kbd></button>
      </div>
      <div id="map" hidden>
        <div id="sheet"></div>
        <div><h2>生活筒</h2><p>地表半径　12 km<br>轴向长度　60 km<br>环向一周　75.40 km</p>
        <p>8 条纵向线　7 条环线<br>56 个换乘站　35 处地标<br>舰首、舰尾各 12 座广场</p>
        <p id="location">选择地名，俯瞰街区</p></div>
      </div>
      <div id="legend" hidden><small>备选 B　 /　 岛基剖面</small>人类意识延续中心　 ·　 40 启用　60 预留</div>
      <div id="explorer">
        <button id="restore" title="复位视角 R" aria-label="复位视角"><svg viewBox="0 0 24 24"><path d="M4 10a8.5 8.5 0 1 1 1.1 7M4 4v6h6"/></svg></button>
        ${Object.entries(views)
          .map(
            ([key, v], i) =>
              '<button data-view="' + key + '"><b>0' + (i + 1) + '</b>' + v.name + '</button>',
          )
          .join('')}
      </div>
      <a href="${linkTo('/preview/station')}" id="workshop">← 模型工坊</a>
      <div id="instructions">拖动观察　滚轮变焦<br>H 隐藏界面</div>
      <output id="meter" hidden></output>
    </div>
  </main>`,
  )
  const surface = $('ramaScene') as HTMLCanvasElement
  const dial = sunControl($('navRama'))
  const { engine, renderer, post } = createSceneRenderer(surface)
  renderer.shadowMap.autoUpdate = false
  const camera = new T.PerspectiveCamera()
  launch.progress(18, '罗摩号', '绘制居住带')
  await launch.paint()
  const atlas = paintAtlas()
  launch.progress(52, '罗摩号', '装配光轴')
  await launch.paint()
  const city = cylinder(atlas)
  const trace = ringInspector(city)
  const lens = $('ringLens'),
    choose = lens.querySelector('select')!
  const tour = lens.querySelector('button')!,
    tourState = lens.querySelector('output')!
  let touring = false,
    played = 0
  tour.onclick = () => {
    if (played >= 30) played = 0
    touring = !touring
    tour.textContent = touring ? '暂停演示' : '继续演示'
    dirty = true
  }
  choose.onchange = () =>
    show(
      'city',
      -1,
      ringLines.find((l) => l.id === choose.value),
    )
  launch.progress(80, '罗摩号', '准备镜头')
  await launch.paint()
  const quality = readQuality()
  let park: ReturnType<typeof garden> | undefined
  let section: ReturnType<typeof islandSection> | undefined
  let active = '',
    pose = views.city,
    up = new T.Vector3(0, 1, 0)
  const angles = new T.Spherical(),
    basis = new T.Quaternion(),
    dir = new T.Vector3()
  let dirty = true,
    last = 0,
    time = 0,
    ms = 0,
    frames = 0
  function resize() {
    engine.resize(innerWidth, innerHeight, quality)
    camera.aspect = innerWidth / innerHeight
    dirty = true
    if (!map.hidden) arrange()
  }
  function reset() {
    basis.setFromUnitVectors(new T.Vector3(0, 1, 0), up)
    camera.up.copy(up)
    angles.setFromVector3(
      dir
        .set(...pose.target)
        .sub(new T.Vector3(...pose.eye))
        .applyQuaternion(basis.clone().invert()),
    )
    angles.radius = 1
    camera.position.set(...pose.eye)
    camera.fov = pose.fov
    dirty = true
  }
  const map = $('map'),
    chart = $('chart')
  function toggleMap(open: boolean) {
    map.hidden = !open
    if (open) arrange()
    $('explorer').hidden = open
    chart.setAttribute('aria-expanded', String(open))
    chart.firstChild!.textContent = open ? '返回场景 ' : '全城展开图 '
    dirty = true
  }
  let viewRequest = 0
  async function show(key: string, idx = -1, line?: Line): Promise<void> {
    const request = ++viewRequest
    const district = districts[idx]
    if (district) key = district.s === 0 && district.a === 0 ? 'park' : 'city'
    if (!park && key !== 'city' && key !== 'section') {
      await parkMaps().ready
      if (request !== viewRequest) return
    }
    toggleMap(false)
    pose = views[key] ?? views.city
    const sight = trace.select(line)
    touring = false
    played = 0
    tour.hidden = !line
    tour.textContent = '30 秒看一圈'
    tourState.textContent = ''
    choose.value = line?.id ?? ''
    lens.hidden = key !== 'city'
    lens.querySelector('span')!.textContent = line
      ? (ringLength / 1000).toFixed(2) + ' km　·　' + line.stops.length + ' 站'
      : ''
    if (sight) pose = { ...sight, name: '环线全景' }
    up.set(0, 1, 0)
    if (district && key === 'city') {
      const { s, a } = district
      pose = {
        name: district.name,
        eye: point(s + 1690, a + (a > 0 ? -3390 : 3390), 1420),
        target: point(s, a, 0),
        fov: 60,
      }
      up.set(-Math.sin(s / radius), Math.cos(s / radius), 0)
    }
    const eye = new T.Vector3(...pose.eye)
    city.traverse((obj) => {
      if (obj.userData.zone)
        obj.visible = line
          ? true
          : district
            ? obj.userData.zone.distanceToSquared(eye) < 10000 ** 2
            : obj.userData.zone.lengthSq() < 8300 ** 2
    })
    active = key
    ;($('metro') as HTMLAnchorElement).href = linkTo(
      line
        ? '/rama?view=rail&line=' + line.id
        : linkFor(district ? standby(districtStops[idx]) : nearestService(undefined, key)),
    )
    $('metro').textContent = district ? districtStops[idx].name + '站' : '城内轨道'
    $('lift').hidden = active !== 'park'
    const start =
      key === 'city'
        ? 'park'
        : ((
            {
              park: 'park',
              tower: 'park',
              verge: 'park',
              rose: 'rose',
              lake: 'lake',
              office: 'plaza',
            } as Record<string, string>
          )[key] ?? 'hall')
    ;($('visit') as HTMLAnchorElement).href = linkTo('/rama?view=walk&start=' + start)
    const close = key !== 'city'
    camera.near = close ? 0.17 : 12
    camera.far = close ? 2600 : 78000
    $('legend').hidden = key !== 'section'
    if (key === 'section') section ??= islandSection()
    else if (close && !park) {
      park = garden(renderer, city, quality)
      // Warm both sides of the reservoir before exposing the ground camera.
      renderer.toneMapping = T.ACESFilmicToneMapping
      const warm = camera.clone(),
        sample = new T.WebGLRenderTarget(64, 36)
      const previous = renderer.getRenderTarget()
      renderer.setRenderTarget(sample)
      try {
        for (const angle of [views.rose, views.park]) {
          warm.position.set(...angle.eye)
          warm.lookAt(...angle.target)
          warm.fov = angle.fov
          warm.aspect = 16 / 9
          warm.updateProjectionMatrix()
          park.update(0, warm)
          renderer.render(park.scene, warm)
        }
      } finally {
        renderer.setRenderTarget(previous)
        sample.dispose()
      }
    }
    $('rama').querySelector('h1 span')!.textContent = pose.name
    $('explorer')
      .querySelectorAll<HTMLButtonElement>('[data-view]')
      .forEach((b) => b.setAttribute('aria-pressed', String(key === b.dataset.view)))
    replacePage('/rama?view=' + key + (district ? '&zone=' + idx : '') + (line ? '&line=' + line.id : ''))
    reset()
  }
  const sheet = $('sheet')
  sheet.append(atlas.ctx.canvas)
  districts.forEach(({ name, s, a }, i) => {
    const pin = document.createElement('button'),
      [x, y] = mapUV(s, a)
    pin.textContent = name
    pin.style.left = x * 100 + '%'
    pin.style.top = y * 100 + '%'
    const marker = document.createElement('i')
    marker.style.left = pin.style.left
    marker.style.top = pin.style.top
    sheet.append(marker)
    pin.onfocus = pin.onpointerenter = () => {
      $('location').textContent = name + '　X ' + (a / 1000).toFixed(1) + ' km'
    }
    pin.onclick = () => show('city', i)
    sheet.append(pin)
  })
  // Resolve label collisions in screen space, keeping actual stations fixed.
  function arrange() {
    const w = sheet.clientWidth,
      h = sheet.clientHeight
    const taken: { x: number; y: number; w: number; h: number }[] = []
    const tags = Array.from(sheet.querySelectorAll('button')).map((pin, i) => ({
      pin,
      w: pin.offsetWidth,
      h: pin.offsetHeight,
      loc: districts[i],
    }))
    for (const tag of tags) {
      const [u, v] = mapUV(tag.loc.s, tag.loc.a)
      const x = T.MathUtils.clamp(u * w - tag.w / 2, 1, w - tag.w - 1)
      for (let d = 0; d <= tags.length; d++) {
        const y = v * h + (d % 2 ? 1 : -1) * (Math.floor(d / 2) + 1) * (tag.h + 3) + (d % 2 ? -tag.h : 0)
        if (
          y < 0 ||
          y + tag.h > h ||
          taken.some(
            (r) => x < r.x + r.w + 2 && x + tag.w + 2 > r.x && y < r.y + r.h + 2 && y + tag.h + 2 > r.y,
          )
        )
          continue
        tag.pin.style.left = x + 'px'
        tag.pin.style.top = y + 'px'
        taken.push({ x, y, w: tag.w, h: tag.h })
        break
      }
    }
  }
  chart.onclick = () => toggleMap(map.hidden)
  $('restore').onclick = reset
  $('explorer')
    .querySelectorAll<HTMLButtonElement>('[data-view]')
    .forEach((b) => {
      b.onclick = () => show(b.dataset.view!)
      if (!['city', 'section'].includes(b.dataset.view!))
        b.onpointerenter = () => {
          parkMaps()
        }
    })
  const opts = pageURL().searchParams
  launch.progress(86, '罗摩号', '准备场景材质')
  await show(
    Object.hasOwn(views, opts.get('view') ?? '') ? opts.get('view')! : 'city',
    Number(opts.get('zone') ?? -1),
    opts.get('view') === 'city' && !opts.has('zone')
      ? ringLines.find((l) => l.id === opts.get('line'))
      : undefined,
  )
  if (opts.get('view') === 'map') toggleMap(true)
  resize()
  engine.watch(resize)
  const pointers = new Map<number, T.Vector2>()
  surface.onpointerdown = (e) => {
    if (pointers.size >= 2 || e.button !== 0) return
    surface.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
  }
  surface.onpointerup =
    surface.onpointercancel =
    surface.onlostpointercapture =
      (e) => {
        pointers.delete(e.pointerId)
      }
  window.addEventListener('blur', () => pointers.clear())
  surface.onpointermove = (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    if (pointers.size === 2) {
      const [a, b] = pointers.values()
      const before = a.distanceTo(b)
      p.set(e.clientX, e.clientY)
      const after = a.distanceTo(b)
      if (before > 5 && after > 5) camera.fov = T.MathUtils.clamp((camera.fov * before) / after, 16, 88)
    } else {
      const step =
        camera.fov * (e.pointerType === 'touch' ? 0.036 / Math.max(innerHeight, 300) : 0.000057)
      angles.theta -= (e.clientX - p.x) * step
      angles.phi = T.MathUtils.clamp(angles.phi + (e.clientY - p.y) * step, 0.032, Math.PI - 0.032)
      p.set(e.clientX, e.clientY)
    }
    dirty = true
  }
  surface.onwheel = (e) => {
    camera.fov = T.MathUtils.clamp(camera.fov * Math.exp(e.deltaY * 0.001), 16, 88)
    dirty = true
  }
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target === choose) return
    if (e.code === 'Digit9') {
      $('visit').click()
      return
    }
    if (e.code === 'KeyT' && map.hidden && active === 'park') {
      $('lift').click()
      return
    }
    if (e.code === 'KeyW' && map.hidden && active !== 'city' && active !== 'section') $('visit').click()
    if (e.code === 'KeyH' && map.hidden) $('overlay').hidden = !$('overlay').hidden
    if (e.code === 'KeyC' && map.hidden) {
      post.amount.value = 1 - post.amount.value
      dirty = true
    }
    if (e.code === 'KeyP') {
      $('meter').hidden = !$('meter').hidden
      dirty = true
    }
    if (e.code === 'KeyM') {
      $('overlay').hidden = false
      toggleMap(map.hidden)
    }
    if (e.code === 'Escape') {
      toggleMap(false)
      $('overlay').hidden = false
    }
    if (e.code === 'KeyR') reset()
    const id = Object.keys(views)[Number(e.key) - 1]
    if (id) show(id)
  })
  let lastLight = -1
  function draw(now: number) {
    const elapsed = now - last
    last = now
    const light = dial.update(document.hidden || !map.hidden ? 0 : Math.min(0.1, elapsed * 0.001))
    if (Math.abs(light.hour - lastLight) > 0.03) {
      city.irradiate(light)
      lastLight = light.hour
      dirty = true
    }
    if (
      document.hidden ||
      !map.hidden ||
      (!dirty &&
        !touring &&
        active === 'city' &&
        $('meter').hidden &&
        radius - Math.hypot(camera.position.x, radius - camera.position.y) > 4600)
    )
      return
    if (dirty) {
      camera.lookAt(dir.setFromSpherical(angles).applyQuaternion(basis).add(camera.position))
      camera.updateProjectionMatrix()
      dirty = false
    }
    time += Math.min(0.1, elapsed / 1000)
    renderer.toneMapping = active === 'city' ? T.NoToneMapping : T.ACESFilmicToneMapping
    const scene = active === 'city' ? city : active === 'section' ? section?.scene : park?.scene
    if (!scene) return
    engine.frame(elapsed, active, () => {
      if (active === 'city') {
        let instant = time
        if (played > 0 || touring) {
          if (touring) played = Math.min(30, played + Math.min(0.2, elapsed * 0.001))
          const stop = trace.at(played / 30)
          instant = stop.instant
          const status = played >= 30 ? '已回到出发站' : (stop.moving ? '下一站　' : '停靠　') + stop.name
          if (tourState.textContent !== status) tourState.textContent = status
          if (played >= 30) {
            touring = false
            tour.textContent = '再看一圈'
          }
        }
        city.transit(instant)
        post.lens.daylight = 0
      } else if (active === 'section' && section) {
        section.jets(time, surface.height)
        post.lens.daylight = 0
      } else if (park) {
        park.update(time, camera, '', 1, true, undefined, 1, engine.layout, light)
        post.lens.daylight = 1
      }
      post.lens.exposure = post.lens.daylight ? 0.9 : 1
      post.sun.copy(light.direction)
      post.draw(scene, camera, time)
    })
    if (elapsed > 0 && elapsed < 500) {
      ms += elapsed
      frames++
    }
    if (ms >= 800) {
      const r = renderer.info.render
      $('meter').textContent =
        ((1000 * frames) / ms).toFixed(1) +
        ' fps   ' +
        r.calls +
        ' calls   ' +
        r.triangles.toLocaleString() +
        ' tris\n' +
        engine.description
      ms = frames = 0
    }
  }
  draw(performance.now())
  renderer.setAnimationLoop(draw)
}
